// Everybody in the garden as drawn here: their ant (hero), their colony, their look, and for the others
// smooth movement from the ten positions a second the server sends (drawn slightly in the past).
import { Hero } from './ant/hero.js'
import { Colony } from './ant/colony.js'
import { acquireLook, releaseLook } from './ant/look.js'
import { COARSE_POINTER, LIGHT, NET } from './config.js'
import { player } from './player.js'
import { ground } from './area.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// What a player is busy with, beside `air`, in the flags of a pose (the server passes four bits on).
export const DOING = { air: 1, food: 2, foe: 4, gate: 8 }
const SHADOW_REACH = LIGHT.shadowRange * Math.SQRT2 + 12 // m from our own ant: no shadow from further out lands in the sun's shadow box
const UNSEEN_STEP = 0.1 // s between steps of a colony nobody looks at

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
    this.doing = 0 // DOING bits of a remote player
    this.owed = 0 // s its colony has not been moved yet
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
    s.push({ at, x, y, z, yaw, speed, flags })
    if (s.length > 20) s.shift()
  }
  interpolate(now, dt) {
    const s = this.samples
    const st = this.state
    if (!s.length) {
      st.speed *= 0.8
      this.clock = undefined
      this.doing = 0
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
    const vy = Math.max(-30, Math.min(30, (y - st.y) / Math.max(dt, 1e-3)))
    st.vy += (vy - st.vy) * Math.min(1, dt * 14)
    st.x = x
    st.y = y
    st.z = z
    st.yaw = yaw
    st.speed = speed
    const flags = (b ?? a).flags
    const grounded = !(flags & DOING.air)
    // The take-off and the landing are felt, as with the player's own ant.
    if (grounded !== st.grounded) this.hero.bump(grounded ? 0.5 : -0.6)
    st.grounded = grounded
    this.doing = flags & ~DOING.air
  }

  update(dt, t, now, serverNow) {
    if (!this.local) this.interpolate(now, dt)
    const s = this.state
    const c = this.colony
    const { swarm } = this
    s.carrying = c.loads.length > 0
    c.time = t
    // Out of view nothing is posed or drawn, and the colony takes bigger steps. The margins hold the shadows, which
    // reach into the picture from outside; it is asked anew every frame, so nothing is late when the camera turns.
    const seen = this.local || swarm.sees(s.x, s.y + 1.5, s.z, 10)
    this.owner.seen = seen || swarm.sees(s.x, s.y + 1.5, s.z, c.reach + 5) || c.hauls.some((l) => swarm.sees(l.x, l.y, l.z, l.radius + 8))
    this.owed += dt
    if (this.owner.seen || this.owed >= UNSEEN_STEP) {
      c.update(this.owed, t, s, serverNow)
      this.owed = 0
    }
    this.hero.group.visible = seen
    if (!this.local && !COARSE_POINTER) this.hero.castShadow(Math.hypot(s.x - player.position.x, s.z - player.position.z) < SHADOW_REACH)
    this.hero.update(dt, t, s, seen)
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
