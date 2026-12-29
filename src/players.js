// Everybody in the garden as drawn here: their ant (hero), their colony, their look, and for the others
// smooth movement from the ten positions a second the server sends (drawn slightly in the past).
import { Hero } from './ant/hero.js'
import { Colony } from './ant/colony.js'
import { acquireLook, releaseLook } from './ant/look.js'
import { COARSE_POINTER, NET } from './config.js'
import { ground } from './area.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export class PlayerView {
  constructor(scene, swarm, info, local) {
    this.id = info.id
    this.local = local
    this.swarm = swarm
    this.hero = new Hero(scene)
    this.hero.body.castShadow = local || !COARSE_POINTER // on phones the others only have their soft shadow
    this.colony = new Colony()
    this.owner = { colony: this.colony, hero: { x: 0, y: 0, z: 0, yaw: 0 }, look: null, colors: null }
    swarm.add(this.owner)
    this.state = { x: info.at[0], y: info.at[1], z: info.at[2], yaw: info.at[3], speed: 0, vy: 0, grounded: true, carrying: false }
    this.samples = []
    this.lookKey = null
    this.parts = null
    this.sync(info)
  }

  sync(info) {
    this.info = info
    this.hero.setBody(info.wear.body)
    this.colony.setCrew(info.ants, info.team, this.local ? 100 : this.cap ?? 100)
    if (info.look !== this.lookKey) this.wear(info.look)
    this.swarm.dress(this.owner, this.parts, info.wear.body)
  }
  setCap(cap) {
    this.cap = cap
    this.colony.setCrew(this.info.ants, this.info.team, this.local ? 100 : cap)
  }

  async wear(look) {
    const old = this.lookKey
    this.lookKey = look
    try {
      const parts = await acquireLook(look)
      if (this.gone || this.lookKey !== look) return releaseLook(look)
      this.parts = parts
      this.hero.setLook(parts)
      this.swarm.dress(this.owner, parts, this.info.wear.body)
      this.onPortrait?.(parts.portrait)
    } catch {
      // Keeps the look it had.
    }
    if (old !== null) releaseLook(old)
    this.dressed = true
  }

  // A position from the server. `sent` = the sender's own clock (ms), so uneven packets still play back evenly;
  // the smallest delay seen lately tells how that clock relates to ours.
  push(now, x, y, z, yaw, speed, flags, sent) {
    const s = this.samples
    const at = sent / 1000
    const last = s[s.length - 1]
    if (last && (at < last.at - 5 || Math.hypot(x - last.x, z - last.z) > 14)) {
      s.length = 0 // teleported, or a new clock: no gliding
      this.offset = undefined
    } else if (last && at <= last.at) return
    const offset = now - at
    this.offset = this.offset === undefined ? offset : Math.min(offset, this.offset + NET.clockDrift)
    s.push({ at, x, y, z, yaw, speed, air: flags & 1 })
    if (s.length > 20) s.shift()
  }
  interpolate(now) {
    const s = this.samples
    const st = this.state
    if (!s.length) {
      st.speed *= 0.8
      this.clock = undefined
      return
    }
    // The drawing clock runs evenly and only leans towards the wanted time.
    const want = now - this.offset - NET.interpDelay
    this.clock = this.clock === undefined || Math.abs(want - this.clock) > 0.5 ? want : this.clock + (now - this.seen) + (want - this.clock - (now - this.seen)) * 0.08
    this.seen = now
    const t = this.clock
    while (s.length > 2 && s[1].at <= t) s.shift()
    const a = s[0]
    const b = s[1]
    let x = a.x
    let y = a.y
    let z = a.z
    let yaw = a.yaw
    let speed = a.speed
    if (b && b.at > a.at) {
      // A little past the newest sample is allowed (dead reckoning), so late packets do not stutter.
      const u = Math.max(0, Math.min(1 + NET.extrapolate / (b.at - a.at), (t - a.at) / (b.at - a.at)))
      x += (b.x - a.x) * u
      y += (b.y - a.y) * Math.min(1, u)
      z += (b.z - a.z) * u
      yaw += wrap(b.yaw - a.yaw) * Math.min(1, u)
      speed = u > 1.0001 && t - b.at > NET.extrapolate ? 0 : a.speed + (b.speed - a.speed) * Math.min(1, u)
    } else if (t - a.at > 0.4) speed = 0
    st.vy = (y - st.y) * 12
    st.x = x
    st.y = y
    st.z = z
    st.yaw = yaw
    st.speed = speed
    st.grounded = !(b ?? a).air
  }

  update(dt, t, now, serverNow) {
    if (!this.local) this.interpolate(now)
    const s = this.state
    s.carrying = this.colony.loads.length > 0
    this.colony.time = t
    this.colony.update(dt, t, s, serverNow)
    this.hero.update(dt, t, s)
    const h = this.owner.hero
    h.x = s.x
    h.y = s.y
    h.z = s.z
    h.yaw = s.yaw
    h.ground = ground(s.x, s.z)
  }

  dispose() {
    this.gone = true
    this.swarm.remove(this.owner)
    this.hero.dispose()
    if (this.lookKey !== null) releaseLook(this.lookKey)
  }
}
