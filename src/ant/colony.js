// One player's colony, for drawing: where the followers walk (on the player's own trail, in rows), where
// each carried load floats, who stands under it, and ants rushing to something being lifted. Cheap steering,
// no physics. Teams (hauls) carry food home on their own way, apart from the player's line. Positions live in
// typed arrays that swarm.js copies into instance buffers.
import { ANTS, HAUL } from '../game/data.js'
import { ground } from '../area.js'
import { alongRoute } from '../game/route.js'

const STEP = 0.35 // m between trail points
const TRAIL = 400
export const MAX_ANTS = 100
const TAU = Math.PI * 2
const HEAD_TOP = 2.2
const ANT_TOP = 1.3
export const OVERHEAD = 1.35 // food up to this radius rides on the player's head

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const P = { x: 0, y: 0, z: 0, tx: 0, tz: 1 }

export class Colony {
  constructor() {
    this.x = new Float32Array(MAX_ANTS)
    this.y = new Float32Array(MAX_ANTS)
    this.z = new Float32Array(MAX_ANTS)
    this.yaw = new Float32Array(MAX_ANTS)
    this.phase = new Float32Array(MAX_ANTS)
    this.amp = new Float32Array(MAX_ANTS)
    this.hop = new Float32Array(MAX_ANTS).fill(1) // 0..1 of a hatching jump
    this.hopX = new Float32Array(MAX_ANTS)
    this.hopZ = new Float32Array(MAX_ANTS)
    this.seed = new Float32Array(MAX_ANTS)
    for (let i = 0; i < MAX_ANTS; i++) {
      this.seed[i] = ((i * 7919) % 997) / 997
      this.phase[i] = this.seed[i] * TAU
    }
    this.count = 0 // plain ants drawn: the bodies 0 .. count - 1
    this.special = [] // bodies of the special ants, from the last one down: { i, u, k, s }
    this.crown = 1 // how big the special ones are drawn (a drink's pop)
    this.line = [] // ants with the player, front first: loads take the first ones, returning teams join the end
    this.hauls = [] // teams on their way home: { id, radius, ants, crew, points, length, at, speed, x, y, z, yaw, tilt, t }
    this.total = 0 // ants owned
    this.trail = new Float32Array(TRAIL * 3)
    this.head = 0
    this.loads = [] // { id, radius, ants, x, y, z, yaw, tilt, t, from }
    this.rush = null // { x, z, radius, ants, k }
    this.still = 0
    this.length = 0 // m the column reaches behind the player
    this.reach = 14 // m from the player to the ant furthest away (teams apart)
  }

  // Everyone behind the hero at once (join, teleport).
  reset(h) {
    const dx = -Math.sin(h.yaw)
    const dz = -Math.cos(h.yaw)
    for (let i = 0; i < TRAIL; i++) {
      const k = (this.head - i + TRAIL * 2) % TRAIL
      const d = Math.min(i * STEP, 11)
      this.trail[k * 3] = h.x + dx * d
      this.trail[k * 3 + 1] = h.y
      this.trail[k * 3 + 2] = h.z + dz * d
    }
    const away = new Set(this.hauls.flatMap((l) => l.crew))
    for (let i = 0; i < MAX_ANTS; i++) {
      if (away.has(i)) continue
      const a = this.seed[i] * TAU
      const r = 1.5 + ((i * 31) % 17) * 0.2
      this.x[i] = h.x + dx * 3 + Math.cos(a) * r
      this.z[i] = h.z + dz * 3 + Math.sin(a) * r
      this.y[i] = h.y
      this.yaw[i] = h.yaw
      this.hop[i] = 1
    }
    this.ready = true
  }

  // ants = owned, team = [[u, kind, stars], ...] of the equipped special ones, cap = most bodies drawn.
  setCrew(ants, team, cap) {
    this.total = ants
    // Special ones keep their body while they stay in the team.
    const stay = new Set(team.map((a) => a[0]))
    const gone = this.special.filter((s) => !stay.has(s.u))
    if (gone.length) {
      this.special = this.special.filter((s) => stay.has(s.u))
      this.forget((i) => gone.some((s) => s.i === i))
    }
    for (const [u, k, s] of team) {
      const known = this.special.find((x) => x.u === u)
      if (known) known.s = s
      else {
        let i = MAX_ANTS - 1
        while (this.special.some((x) => x.i === i)) i--
        this.special.push({ i, u, k, s })
        if (this.ready) {
          // Comes out beside the first one.
          const at = this.line[0] ?? 0
          this.x[i] = this.x[at]
          this.z[i] = this.z[at]
          this.y[i] = this.y[at]
        }
        this.line.unshift(i)
      }
    }
    const takes = team.reduce((n, a) => n + ANTS[a[1]].takes, 0)
    const before = this.count
    const n = (this.count = Math.max(0, Math.min(ants - takes, cap - team.length, MAX_ANTS - team.length)))
    if (n < before) this.forget((i) => i >= n && i < before)
    for (let i = before; i < n; i++) {
      if (this.ready && this.line.length) {
        const at = this.line[this.line.length - 1]
        this.x[i] = this.x[at]
        this.z[i] = this.z[at]
        this.y[i] = this.y[at]
        this.hop[i] = 1
      }
      this.line.push(i)
    }
  }
  forget(test) {
    this.line = this.line.filter((i) => !test(i))
    for (const l of this.hauls) l.crew = l.crew.filter((i) => !test(i))
  }
  isSpecial(i) {
    return i >= this.count
  }
  // Takes the bodies of a load out of the line: so many plain ones, and the named special ones.
  pick(load, from) {
    const out = []
    const want = new Set(this.special.filter((s) => load.sp.includes(s.u)).map((s) => s.i))
    let plain = load.ants
    for (let k = from; k < this.line.length; k++) {
      const i = this.line[k]
      if (this.isSpecial(i) ? want.has(i) : plain > 0 && plain--) out.push(i)
    }
    const set = new Set(out)
    this.line = this.line.filter((i) => !set.has(i))
    return out
  }
  // A newborn jumps out of the nest at (x, z).
  hatchFrom(x, z) {
    const i = this.count - 1
    if (i < 0) return
    this.x[i] = this.hopX[i] = x
    this.z[i] = this.hopZ[i] = z
    this.hop[i] = 0
  }

  addLoad(load, from) {
    // Its crew stands at the front of the line, behind the crews of what is carried already.
    const at = this.loads.reduce((n, l) => n + l.under, 0)
    const crew = this.pick(load, at)
    this.line.splice(at, 0, ...crew)
    this.loads.push({ ...load, under: crew.length, x: from.x, y: from.y ?? 0, z: from.z, yaw: from.r ?? 0, tilt: 0, t: 0, fx: from.x, fy: from.y ?? 0, fz: from.z, fr: from.r ?? 0 })
  }
  removeLoad(id) {
    const i = this.loads.findIndex((l) => l.id === id)
    if (i >= 0) return this.loads.splice(i, 1)[0]
    const k = this.hauls.findIndex((l) => l.id === id)
    if (k < 0) return null
    const l = this.hauls.splice(k, 1)[0]
    this.line.push(...l.crew)
    return l
  }
  // A team takes a piece home. way = { points, length, at, speed } (at = server ms when it was lifted).
  // `from` = where it lay; `now` = server ms, to find a team that is already under way.
  addHaul(load, way, from, now) {
    // The first ants that carry nothing: those already round the food.
    const crew = this.pick(load, this.loads.reduce((n, l) => n + l.under, 0))
    const l = { ...load, ...way, crew, x: from.x, y: 0, z: from.z, floor: ground(from.x, from.z), yaw: from.r ?? 0, tilt: 0, t: 0, tx: 0, tz: 1 }
    this.hauls.push(l)
    if (now - way.at > 2000) {
      l.t = 9
      this.place(l, now)
      crew.forEach((i, j) => {
        this.x[i] = l.x + Math.cos(j * 2.4) * l.radius * 0.6
        this.z[i] = l.z + Math.sin(j * 2.4) * l.radius * 0.6
        this.hop[i] = 1
      })
    }
    return l
  }
  hauling(id) {
    return this.hauls.find((l) => l.id === id)
  }
  place(l, now) {
    alongRoute(l.points, Math.max(0, (now - l.at) / 1000 - HAUL.gather) * l.speed, l)
  }
  *carried() {
    yield* this.loads
    yield* this.hauls
  }
  get biggest() {
    return this.loads.reduce((r, l) => Math.max(r, l.radius), 0)
  }

  sample(d) {
    const f = Math.max(0, Math.max(0, d) / STEP + this.lead)
    const i = Math.min(TRAIL - 2, Math.floor(f))
    const u = Math.min(1, f - i)
    const a = ((this.head - i + TRAIL) % TRAIL) * 3
    const b = ((this.head - i - 1 + TRAIL) % TRAIL) * 3
    const T = this.trail
    P.x = T[a] + (T[b] - T[a]) * u
    P.y = T[a + 1] + (T[b + 1] - T[a + 1]) * u
    P.z = T[a + 2] + (T[b + 2] - T[a + 2]) * u
    // Direction of travel, over a little length so corners stay smooth.
    const c = ((this.head - Math.min(TRAIL - 1, i + 3) + TRAIL) % TRAIL) * 3
    const e = ((this.head - Math.max(0, i - 2) + TRAIL) % TRAIL) * 3
    const dx = T[e] - T[c]
    const dz = T[e + 2] - T[c + 2]
    const l = Math.hypot(dx, dz)
    if (l > 1e-3) {
      P.tx = dx / l
      P.tz = dz / l
    }
    return P
  }

  // h = the hero { x, y, z, yaw, speed }, now = server ms
  update(dt, t, h, now) {
    if (!this.ready) this.reset(h)
    const T = this.trail
    let a = this.head * 3
    let gone = Math.hypot(h.x - T[a], h.z - T[a + 2])
    if (gone > 12) {
      this.reset(h)
      gone = 0
      a = this.head * 3
    }
    while (gone >= STEP) {
      const k = STEP / gone
      const nx = T[a] + (h.x - T[a]) * k
      const nz = T[a + 2] + (h.z - T[a + 2]) * k
      this.head = (this.head + 1) % TRAIL
      a = this.head * 3
      T[a] = nx
      T[a + 1] = h.y
      T[a + 2] = nz
      gone -= STEP
    }
    this.lead = -gone / STEP // the trail's newest point is `gone` behind the hero
    this.still = h.speed < 0.5 ? this.still + dt : 0
    P.tx = Math.sin(h.yaw)
    P.tz = Math.cos(h.yaw)

    // --- Loads -----------------------------------------------------------------------------
    let back = 1.7
    let next = 0 // next free follower
    this.loads.forEach((l, k) => {
      l.t += dt
      let tx
      let ty
      let tz
      let yaw
      const mine = l.under
      if (k === 0 && l.radius <= OVERHEAD) {
        tx = h.x - Math.sin(h.yaw) * 0.1 + Math.sin(h.yaw) * 0.5
        tz = h.z - Math.cos(h.yaw) * 0.1 + Math.cos(h.yaw) * 0.5
        ty = h.y + HEAD_TOP
        yaw = h.yaw
      } else {
        back += l.radius + 0.5
        const p = this.sample(back)
        tx = p.x
        tz = p.z
        ty = p.y + ANT_TOP
        yaw = Math.atan2(p.tx, p.tz)
        back += l.radius + 0.6
      }
      // Up from the ground in an arc, then carried.
      const u = clamp(l.t / 0.5, 0, 1)
      const e = 1 - (1 - u) ** 3
      l.x = l.fx + (tx - l.fx) * e
      l.z = l.fz + (tz - l.fz) * e
      l.y = l.fy + (ty - l.fy) * e + Math.sin(u * Math.PI) * (1 + l.radius * 0.4)
      const d = Math.atan2(Math.sin(yaw - l.yaw), Math.cos(yaw - l.yaw))
      l.yaw += d * (1 - Math.exp(-7 * dt))
      const beat = Math.min(1, h.speed / 8)
      l.y += Math.abs(Math.sin(t * 9.5 + k)) * 0.09 * beat
      l.tilt = Math.sin(t * 9.5 + k) * (0.05 + 0.03 / (0.5 + l.radius)) * beat
      l.first = next
      next += mine
    })

    // --- Teams ---
    this.hauls.forEach((l, k) => {
      l.t += dt
      const x = l.x
      const z = l.z
      this.place(l, now)
      const moving = Math.hypot(l.x - x, l.z - z) > 1e-4 ? 1 : 0
      const u = clamp(l.t / 0.5, 0, 1)
      l.floor += (ground(l.x, l.z) - l.floor) * (1 - Math.exp(-12 * dt))
      l.y = l.floor + ANT_TOP * (1 - (1 - u) ** 3) + Math.sin(u * Math.PI) * (1 + l.radius * 0.4) + Math.abs(Math.sin(t * 9.5 + k)) * 0.09 * moving
      l.tilt = Math.sin(t * 9.5 + k) * (0.05 + 0.03 / (0.5 + l.radius)) * moving
      const yaw = Math.atan2(l.tx, l.tz)
      l.yaw += Math.atan2(Math.sin(yaw - l.yaw), Math.cos(yaw - l.yaw)) * (1 - Math.exp(-7 * dt))
      l.crew.forEach((i, j) => {
        const r = l.crew.length === 1 ? 0 : Math.sqrt((j + 0.5) / l.crew.length) * l.radius * 0.86
        const a = j * 2.39996
        this.step(i, dt, l.x + Math.cos(a) * r, l.floor, l.z + Math.sin(a) * r, l.yaw, l.speed * 1.45 + 8)
      })
    })

    // --- Followers -----------------------------------------------------------------------------
    const n = this.line.length
    const free = Math.max(0, n - next)
    const cols = clamp(Math.round(Math.sqrt(free) * 0.9), 1, 8)
    const top = Math.max(7, h.speed * 1.45 + 5)
    let load = 0
    let reach = back * back // loads count too
    // i = place in the line, ant = which one stands there.
    for (let i = 0; i < n; i++) {
      const ant = this.line[i]
      let tx
      let ty
      let tz
      let face = null
      while (load < this.loads.length && i >= this.loads[load].first + this.loads[load].under) load++
      const l = load < this.loads.length && i >= this.loads[load].first ? this.loads[load] : null
      if (l) {
        const j = i - l.first
        if (load === 0 && l.radius <= OVERHEAD) {
          const p = this.sample(1.5 + Math.floor(j / 2) * 1.1)
          const side = l.under === 1 ? 0 : (j % 2 ? 0.5 : -0.5)
          tx = p.x + p.tz * side
          tz = p.z - p.tx * side
          ty = p.y
          face = Math.atan2(p.tx, p.tz)
        } else {
          // Rings under the load.
          const u = Math.sqrt((j + 0.5) / l.under) * l.radius * 0.86
          const ang = j * 2.39996
          tx = l.x + Math.cos(ang) * u
          tz = l.z + Math.sin(ang) * u
          ty = l.y - ANT_TOP
          if (l.t < 0.5) ty = h.y
          face = l.yaw
        }
      } else if (this.rush && i - next < this.rush.ants) {
        const r = this.rush
        const j = i - next
        const ring = Math.max(6, r.ants)
        const ang = ((j + 0.5) / Math.min(ring, Math.max(1, r.ants))) * TAU + 0.6
        const rad = r.radius * (0.75 + (j % 3) * 0.2) + 0.55
        tx = r.x + Math.cos(ang) * rad
        tz = r.z + Math.sin(ang) * rad
        ty = ground(tx, tz) + (r.climb ? Math.max(0, Math.sin(t * 9 + j * 1.7)) * r.climb : 0)
        face = Math.atan2(r.x - tx, r.z - tz)
      } else {
        const j = i - next
        const row = Math.floor(j / cols)
        const inRow = Math.min(cols, free - row * cols)
        const p = this.sample(back + 0.5 + row * 1.12 + (j % 2) * 0.22)
        const side = (j % cols) - (inRow - 1) / 2
        const mill = Math.min(1, this.still * 0.5)
        const wob = Math.sin(t * (0.5 + this.seed[ant]) + this.seed[ant] * 40) * mill * 0.55
        const w2 = Math.cos(t * (0.4 + this.seed[ant] * 0.8) + this.seed[ant] * 70) * mill * 0.55
        tx = p.x + p.tz * (side * 0.98 + (this.seed[ant] - 0.5) * 0.3) + wob
        tz = p.z - p.tx * (side * 0.98 + (this.seed[ant] - 0.5) * 0.3) + w2
        ty = p.y
      }
      // Back from the nest: hurry until the line is near.
      const late = Math.abs(tx - this.x[ant]) + Math.abs(tz - this.z[ant]) > 14 ? Math.max(16, top * 1.35) : 0
      this.step(ant, dt, tx, ty, tz, face, Math.max(late, top * (this.rush ? 1.5 : 1)))
      const d2 = (this.x[ant] - h.x) ** 2 + (this.z[ant] - h.z) ** 2
      if (d2 > reach) reach = d2
    }
    this.reach = Math.sqrt(reach)
    this.length = back + Math.ceil(free / cols) * 1.12
  }

  // One ant runs towards (tx, ty, tz) at `top` m/s at most and looks along `face` (null = where it goes).
  step(i, dt, tx, ty, tz, face, top) {
    const follow = 1 - Math.exp(-9 * dt)
    let vx = (tx - this.x[i]) * follow
    let vz = (tz - this.z[i]) * follow
    const step = Math.hypot(vx, vz)
    const most = top * dt
    if (step > most) {
      vx *= most / step
      vz *= most / step
    }
    if (this.hop[i] < 1) {
      // Out of the nest in one big jump, then it runs to the line.
      this.hop[i] = Math.min(1, this.hop[i] + dt / 0.65)
      const u = this.hop[i]
      this.x[i] = this.hopX[i] + (tx - this.hopX[i]) * Math.min(0.5, u * 0.5)
      this.z[i] = this.hopZ[i] + (tz - this.hopZ[i]) * Math.min(0.5, u * 0.5)
      this.y[i] = ty + 0.8 * (1 - u) + Math.sin(u * Math.PI) * 3
      this.yaw[i] += dt * 9 * (1 - u)
      return
    }
    this.x[i] += vx
    this.z[i] += vz
    this.y[i] += (ty - this.y[i]) * (1 - Math.exp(-14 * dt))
    const speed = Math.min(step, most) / Math.max(dt, 1e-3)
    const walking = speed > 0.35
    const want = walking && (!face || speed > 3) ? Math.atan2(vx, vz) : face
    if (want !== null) {
      const d = Math.atan2(Math.sin(want - this.yaw[i]), Math.cos(want - this.yaw[i]))
      this.yaw[i] += d * (1 - Math.exp(-11 * dt))
    }
    this.phase[i] = (this.phase[i] + Math.min(44, speed * 5) * dt) % (TAU * 64)
    this.amp[i] += ((walking ? 1 : 0) - this.amp[i]) * (1 - Math.exp(-10 * dt))
  }
}
