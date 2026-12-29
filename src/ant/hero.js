// A player's own ant: the skinned body, the Bloxity head on its neck, and all of its movement: six-legged
// gait matched to the ground speed, body bob, antennae that lag behind, a head that looks at things, jumps,
// landings, straining under a load, and Bloxity emotes mapped onto the head, body and front legs.
import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { HIP_Y, LEGS, buildHeroBody, makeHeroMesh } from './model.js'
import { bodyColors, heroMaterial, setHeroColors } from './materials.js'

let sharedBody = null
const ease = (rate, dt) => 1 - Math.exp(-rate * dt)
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const STRIDE = 3.3 // rad of gait per metre
const deg = Math.PI / 180

export class Hero {
  constructor(scene) {
    this.group = new Group()
    this.group.rotation.order = 'YXZ'
    this.colors = bodyColors('midnight')
    this.material = heroMaterial(this.colors)
    sharedBody ??= buildHeroBody()
    const { mesh, bones } = makeHeroMesh(sharedBody, this.material)
    this.body = mesh
    this.bones = bones
    this.group.add(mesh)
    this.head = null
    scene.add(this.group)
    this.scene = scene
    this.phase = 0
    this.amp = 0
    this.lastYaw = 0
    this.turn = 0
    this.squash = 0 // >0 squashed, springs back
    this.squashV = 0
    this.look = { yaw: 0, pitch: 0 }
    this.ant = { x: 0, z: 0, vx: 0, vz: 0 }
    this.air = 0
    this.carry = 0
    this.strain = 0 // 0..1 while lifting
    this.emote = null
    this.steps = 0
    this.lookAt = null // { x, y, z } world point the head turns to
  }

  setBody(id) {
    if (this.colors.id === id) return
    this.colors = bodyColors(id)
    setHeroColors(this.material, this.colors)
  }
  // parts = a look from look.js
  setLook(parts) {
    if (this.head) {
      this.bones.neck.remove(this.head)
      this.head.material.dispose()
    }
    this.head = new Mesh(parts.head, new MeshStandardMaterial({ map: parts.texture, vertexColors: true, roughness: 0.75, alphaTest: 0.35 }))
    this.head.castShadow = this.body.castShadow
    this.bones.neck.add(this.head)
  }
  castShadow(on) {
    this.body.castShadow = on
    if (this.head) this.head.castShadow = on
  }
  // Squash and stretch: k > 0 squashes, < 0 stretches.
  bump(k) {
    this.squashV += k * 9
  }
  playEmote(clip) {
    this.emote = clip ? { clip, t: 0, w: 0 } : null
  }

  // s = { x, y, z, yaw, speed, grounded, vy, carrying }
  // seen = false: only the clockwork runs (steps are still heard), the bones are left alone.
  update(dt, t, s, seen = true) {
    const b = this.bones
    const g = this.group
    g.position.set(s.x, s.y, s.z)
    const yawRate = wrap(s.yaw - this.lastYaw) / Math.max(dt, 1e-3)
    this.lastYaw = s.yaw
    this.turn += (clamp(yawRate * 0.04, -0.3, 0.3) - this.turn) * ease(9, dt)
    const moving = s.speed > 0.4
    if (moving && this.emote) this.emote = null
    this.amp += ((moving ? Math.min(1, 0.45 + s.speed / 14) : 0) - this.amp) * ease(moving ? 14 : 9, dt)
    this.phase += Math.min(46, s.speed * STRIDE) * dt
    const steps = Math.floor(this.phase / Math.PI)
    this.stepped = steps !== this.steps && s.grounded && moving
    this.steps = steps
    this.air += ((s.grounded ? 0 : 1) - this.air) * ease(s.grounded ? 16 : 10, dt)
    this.carry += ((s.carrying ? 1 : 0) - this.carry) * ease(8, dt)

    // Spring for squash and stretch.
    this.squashV += (-this.squash * 190 - this.squashV * 13) * dt
    this.squash += this.squashV * dt
    if (!seen) {
      if (this.emote) this.emotePose(dt)
      return
    }
    const sq = clamp(this.squash, -0.35, 0.4)
    g.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5)
    const lean = Math.min(0.1, s.speed * 0.007)
    g.rotation.set(lean * (1 - this.air) - clamp(s.vy * 0.016, -0.25, 0.25) * this.air, s.yaw, -this.turn * 0.55)

    // Body: bob with the steps, breathe when still, tremble when straining.
    const bob = Math.abs(Math.sin(this.phase)) * 0.07 * this.amp
    const breath = Math.sin(t * 2.1) * 0.014 * (1 - this.amp)
    const shake = this.strain * Math.sin(t * 47) * 0.03
    const e = this.emotePose(dt)
    b.body.position.set(shake, HIP_Y + bob + breath - this.strain * 0.1 + (e.lift || 0), 0)
    b.body.rotation.set(Math.sin(this.phase * 2) * 0.02 * this.amp + e.body.x, Math.sin(this.phase) * 0.045 * this.amp + e.body.y, e.body.z)
    b.gaster.rotation.set(0.05 + Math.sin(this.phase * 2 + 0.7) * 0.05 * this.amp + breath * 3 - this.air * 0.25 - this.strain * 0.15, -this.turn * 0.9 - Math.sin(this.phase + 0.6) * 0.07 * this.amp, 0)

    // Head: towards something interesting, else with the movement.
    let wy = 0
    let wp = 0
    if (this.lookAt && !this.emote) {
      const dx = this.lookAt.x - s.x
      const dz = this.lookAt.z - s.z
      const a = wrap(Math.atan2(dx, dz) - s.yaw)
      if (Math.abs(a) < 1.9) {
        wy = clamp(a, -0.95, 0.95)
        wp = clamp(-(this.lookAt.y - s.y - 1.6) / Math.max(2, Math.hypot(dx, dz)), -0.4, 0.45)
      }
    }
    this.look.yaw += (wy - this.look.yaw) * ease(8, dt)
    this.look.pitch += (wp - this.look.pitch) * ease(8, dt)
    b.neck.rotation.set(this.look.pitch - bob * 0.5 + this.strain * 0.12 + this.carry * 0.06 + e.head.x, this.look.yaw + this.turn * 0.6 + e.head.y, Math.sin(this.phase) * 0.03 * this.amp + e.head.z)

    // Antennae: a damped spring dragged behind the head.
    const a = this.ant
    const px = this.turn * 2.6
    const pz = -s.speed * 0.028 - s.vy * 0.02 * this.air
    a.vx += ((px - a.x) * 160 - a.vx * 11) * dt
    a.vz += ((pz - a.z) * 160 - a.vz * 11) * dt
    a.x += a.vx * dt
    a.z += a.vz * dt
    const twitch = Math.sin(t * 3.1) * Math.sin(t * 7.3) * 0.09
    for (const [n, side] of [['L', -1], ['R', 1]]) {
      b[`ant${n}`].rotation.set(clamp(a.z, -0.8, 0.8) + twitch * side + 0.1, 0, clamp(a.x, -0.6, 0.6) - side * (0.05 + this.strain * 0.3))
      b[`ant${n}2`].rotation.set(clamp(a.z * 1.4, -0.9, 0.9) + Math.sin(t * 5.3 + side) * 0.07, 0, clamp(a.x * 1.2, -0.6, 0.6))
    }

    // Legs.
    LEGS.forEach((l, i) => {
      const ph = this.phase + l.phase
      const swing = Math.sin(ph) * 0.44 * this.amp
      const lift = Math.max(0, Math.cos(ph)) * this.amp
      const tuck = this.air * (0.5 + 0.1 * Math.sin(t * 22 + i))
      const leg = b[`leg${i}`]
      const shin = b[`shin${i}`]
      leg.rotation.set(0, -swing * l.side, l.side * (lift * 0.3 + tuck * 0.5 - this.strain * 0.12))
      shin.rotation.set(0, 0, l.side * (lift * 0.2 - tuck * 1.1 + this.strain * 0.1))
      if (l.row === 0 && e.w > 0) {
        const arm = l.side > 0 ? e.armL : e.armR
        leg.rotation.set(leg.rotation.x * (1 - e.w) + arm.x * e.w, leg.rotation.y * (1 - e.w) + arm.y * e.w, leg.rotation.z * (1 - e.w) + arm.z * e.w)
        shin.rotation.x += arm.bend * e.w
      }
    })
  }

  // The Bloxity clip (degree deltas per bone of a two-armed rig) read onto an ant: Neck1 -> head, Spine1 ->
  // body, arms -> front legs.
  emotePose(dt) {
    const p = POSE
    p.w = 0
    p.lift = 0
    for (const k of ['body', 'head']) p[k].set(0, 0, 0)
    const e = this.emote
    if (!e) return p
    e.t += dt
    const { clip } = e
    if (!clip.loop && e.t > clip.len + 0.15) {
      this.emote = null
      return p
    }
    e.w = Math.min(1, e.w + dt / 0.12)
    const w = clip.loop ? e.w : e.w * clamp((clip.len + 0.15 - e.t) / 0.15, 0, 1)
    const at = clip.loop ? e.t % clip.len : e.t
    const read = (bone, out) => sample(clip.tracks?.[bone], at, out)
    read('Neck1', V)
    p.head.copy(V).multiplyScalar(deg * w)
    read('Spine1', V)
    p.body.set(V.x * 0.5, V.y * 0.7, V.z * 0.7).multiplyScalar(deg * w)
    for (const [side, out] of [['L', p.armL], ['R', p.armR]]) {
      read(`Arm${side}1`, V)
      read(`Arm${side}2`, V2)
      const s = side === 'L' ? 1 : -1
      const up = Math.min(1.3, V.length() * deg * 0.75)
      out.x = clamp(V.x * deg * 0.45, -1.2, 1.2)
      out.y = clamp(-V.y * deg * 0.4, -0.8, 0.8)
      out.z = s * up
      out.bend = clamp(V2.x * deg * 0.4, -1, 1)
    }
    p.w = w
    p.lift = Math.min(0.2, (p.armL.z - p.armR.z) * 0.05) * w
    return p
  }

  dispose() {
    this.scene.remove(this.group)
    this.material.dispose()
    this.head?.material.dispose()
    this.body.skeleton.dispose()
  }
}
const V = new Vector3()
const V2 = new Vector3()
const POSE = { w: 0, lift: 0, body: new Vector3(), head: new Vector3(), armL: { x: 0, y: 0, z: 0, bend: 0 }, armR: { x: 0, y: 0, z: 0, bend: 0 } }
// [[time, x, y, z], ...] with smoothstep between keys, clamped outside.
function sample(track, t, out) {
  out.set(0, 0, 0)
  if (!Array.isArray(track) || !track.length) return out
  let i = 0
  while (i < track.length - 1 && track[i + 1][0] <= t) i++
  const a = track[i]
  const b = track[Math.min(i + 1, track.length - 1)]
  const u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0
  const s = u * u * (3 - 2 * u)
  return out.set(a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, a[3] + (b[3] - a[3]) * s)
}
