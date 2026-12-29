// The attackers as drawn here, smooth between the ten positions a second the server sends; the marks on the ground
// that show where an attack (or a hazard) will hit; and the sparkling ingredients.
import { BufferAttribute, CircleGeometry, Color, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, RingGeometry, Euler, Vector3 } from 'three'
import { FOES, ITEMS } from '../game/data.js'
import { ground } from '../area.js'
import { buildFoe } from './models.js'

const ease = (rate, dt) => 1 - Math.exp(-rate * dt)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const TAU = Math.PI * 2

function material() {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
  m.userData = { uGait: { value: 0 }, uWalk: { value: 0 }, uFlap: { value: 0 }, uFlash: { value: 0 } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 limb;\nattribute float wing;\nuniform float uGait;\nuniform float uWalk;\nuniform float uFlap;').replace('#include <begin_vertex>', `#include <begin_vertex>
      if (limb.z != 0.0) {
        float a = sin(uGait + limb.w) * limb.z * uWalk;
        vec2 d = transformed.xz - limb.xy;
        transformed.xz = limb.xy + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a));
        transformed.y += max(0.0, cos(uGait + limb.w)) * 0.12 * uWalk * min(1.0, length(d));
      }
      if (wing != 0.0) transformed.y += abs(transformed.x - limb.x) * sin(uFlap) * 0.65;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlash;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * uFlash;')
  }
  m.customProgramCacheKey = () => 'foe'
  return m
}

export class FoeView {
  constructor(scene) {
    this.scene = scene
    this.list = new Map()
    this.geo = new Map()
    this.marks = []
    this.root = new Group()
    scene.add(this.root)
    // Ground marks: a pale plate and a red filling that grows until the hit.
    this.circle = new CircleGeometry(1, 40)
    this.circle.rotateX(-Math.PI / 2)
    this.rim = new RingGeometry(0.94, 1, 44)
    this.rim.rotateX(-Math.PI / 2)
    this.quad = new PlaneGeometry(1, 1)
    this.quad.rotateX(-Math.PI / 2)
    this.quad.translate(0, 0, 0.5)
    const mat = (color, opacity) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })
    this.mPlate = mat('#ff5a4a', 0.26)
    this.mFill = mat('#ff2a3a', 0.5)
    this.mRim = mat('#ffffff', 0.85)
    // Ingredients on the ground.
    const spark = new IcosahedronGeometry(0.42, 1)
    spark.setAttribute('color', new BufferAttribute(new Float32Array(spark.attributes.position.count * 3).fill(1), 3))
    this.sparks = new InstancedMesh(spark, new MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.25 }), 8)
    this.sparks.frustumCulled = false
    this.sparks.count = 0
    this.root.add(this.sparks)
    this.spots = new Map()
  }

  clear() {
    for (const f of this.list.values()) {
      this.root.remove(f.mesh)
      f.mesh.material.dispose()
    }
    this.list.clear()
    for (const g of this.geo.values()) g.dispose()
    this.geo.clear()
    this.spots.clear()
    for (const m of this.marks) this.root.remove(m.group)
    this.marks.length = 0
  }
  add(info) {
    const k = FOES[info.kind]
    if (!this.geo.has(info.kind)) this.geo.set(info.kind, buildFoe(info.kind))
    const mesh = new Mesh(this.geo.get(info.kind), material())
    mesh.castShadow = true
    mesh.frustumCulled = false
    const size = k.size * (info.guard ? 0.95 : 0.62)
    const f = { id: info.id, kind: info.kind, k, guard: !!info.guard, mesh, size, x: info.x, z: info.z, y: ground(info.x, info.z), yaw: info.yaw, tx: info.x, tz: info.z, tyaw: info.yaw, s: info.s, hp: info.hp, shown: info.hp, max: info.max, power: info.power, back: info.back, gait: 0, walk: 0, squash: 0, squashV: 0, flash: 0, tip: 0, down: info.s === 6 ? 9 : 0, seed: (info.id * 0.7) % 6, strike: null }
    mesh.visible = !f.down
    this.root.add(mesh)
    this.list.set(f.id, f)
    return f
  }
  setGraphics(near) {
    this.near = near
  }

  // Marks: { shape, x, z, yaw, r | len, w, at, hit } in server ms.
  mark(m) {
    const group = new Group()
    const plate = new Mesh(m.shape === 'line' ? this.quad : this.circle, this.mPlate)
    const fill = new Mesh(plate.geometry, this.mFill)
    group.add(plate, fill)
    if (m.shape === 'circle') group.add(new Mesh(this.rim, this.mRim))
    group.position.set(m.x, ground(m.x, m.z) + 0.12, m.z)
    group.rotation.y = m.yaw ?? 0
    if (m.shape === 'line') group.scale.set(m.w, 1, m.len)
    else group.scale.setScalar(m.r)
    for (const c of group.children) c.renderOrder = 2
    this.root.add(group)
    const mark = { ...m, group, fill }
    this.marks.push(mark)
    return mark
  }

  update(dt, t, now, fx) {
    for (const f of this.list.values()) {
      const u = f.mesh.material.userData
      if (f.down) {
        // Flips over, puffs away.
        f.down += dt
        const k = Math.min(1, f.down / 0.7)
        f.mesh.visible = k < 1
        f.mesh.rotation.set(0, f.yaw, k * Math.PI, 'YXZ')
        f.mesh.position.y = f.y + Math.sin(k * Math.PI) * 3 + k * f.size
        f.mesh.scale.setScalar(f.size * (1 - k ** 3))
        continue
      }
      const e = ease(f.strike?.leap && now > f.strike.hit - 260 ? 16 : 9, dt)
      const dx = (f.tx - f.x) * e
      const dz = (f.tz - f.z) * e
      f.x += dx
      f.z += dz
      f.y += (ground(f.x, f.z) - f.y) * ease(10, dt)
      f.yaw += wrap(f.tyaw - f.yaw) * ease(10, dt)
      const speed = Math.hypot(dx, dz) / Math.max(dt, 1e-3)
      f.walk += (Math.min(1, speed / 3) - f.walk) * ease(9, dt)
      f.gait += dt * (4 + speed * 1.9)
      u.uGait.value = f.gait
      u.uWalk.value = f.walk
      u.uFlap.value = t * (f.k.fly ? 34 : 0)
      f.flash = Math.max(0, f.flash - dt * 7)
      u.uFlash.value = f.flash * 0.7
      f.shown += (f.hp - f.shown) * ease(7, dt)
      f.squashV += (-f.squash * 170 - f.squashV * 11) * dt
      f.squash += f.squashV * dt
      // Winding up: crouches and trembles, then springs.
      const s = f.strike
      let crouch = 0
      let hop = 0
      if (s) {
        const k = (now - s.at) / (s.hit - s.at)
        crouch = k < 0.85 ? Math.min(1, k * 2.4) * 0.26 : 0
        if (s.leap && k > 0.72 && k < 1.1) hop = Math.sin(((k - 0.72) / 0.38) * Math.PI) * 5
        if (now > s.hit + 200) f.strike = null
      }
      const fly = f.k.fly ? f.k.fly + Math.sin(t * 2.3 + f.seed) * 0.35 - (hop ? f.k.fly * 0.8 : 0) : 0
      const sq = Math.max(-0.3, Math.min(0.35, f.squash)) + crouch
      f.mesh.position.set(f.x + (crouch ? Math.sin(t * 60) * 0.08 : 0), f.y + fly + hop + Math.abs(Math.sin(f.gait)) * 0.1 * f.walk, f.z)
      f.mesh.rotation.set(crouch * -0.35, f.yaw, Math.sin(t * 1.9 + f.seed) * 0.02, 'YXZ')
      f.mesh.scale.set(f.size * (1 + sq * 0.45), f.size * (1 - sq), f.size * (1 + sq * 0.45))
    }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]
      const k = (now - m.at) / (m.hit - m.at)
      if (k > 1.12) {
        this.root.remove(m.group)
        this.marks.splice(i, 1)
        continue
      }
      const u = Math.min(1, Math.max(0.001, k))
      if (m.shape === 'line') m.fill.scale.set(1, 1, u)
      else m.fill.scale.setScalar(u)
    }
    let n = 0
    for (const s of this.spots.values()) {
      if (n >= 8) break
      const y = ground(s.x, s.z) + 0.95 + Math.sin(t * 2.4 + s.id) * 0.2
      this.sparks.setMatrixAt(n, m4.compose(v.set(s.x, y, s.z), q.setFromEuler(eu.set(t, t * 1.6 + s.id, 0)), one.setScalar(1)))
      this.sparks.setColorAt(n++, c.set(ITEMS[s.item].color))
      if (fx && Math.random() < dt * 5 * fx.scale) fx.one({ x: s.x + (Math.random() - 0.5) * 1.6, y: y + (Math.random() - 0.5) * 1.2, z: s.z + (Math.random() - 0.5) * 1.6, vy: 0.7, size: 0.42, life: 0.7, color: ITEMS[s.item].color, shape: 'star', spin: 3, glow: 1.4 })
    }
    this.sparks.count = n
    this.sparks.visible = n > 0
    if (n) {
      this.sparks.instanceMatrix.needsUpdate = true
      this.sparks.instanceColor.needsUpdate = true
    }
  }
}
const m4 = new Matrix4()
const q = new Quaternion()
const eu = new Euler()
const v = new Vector3()
const one = new Vector3()
const c = new Color()
export { TAU }
