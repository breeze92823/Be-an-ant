// All food on screen: lying around, carried, and flying into nests. One instanced mesh per kind.
import { BackSide, Color, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three'
import { FOODS, SPAWN_RULES } from '../game/data.js'
import { ground } from '../area.js'
import { foodSize } from '../game/rules.js'
import { dropFood, foodGeometry } from './models.js'
import { foodMaterial } from './material.js'

const FAR2 = 900 // m^2 (for a 1.7 m piece) from which the light model is used
const EXTRA = 44 // carried, flying and topped-up pieces beyond the garden's own
const m4 = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const v = new Vector3()
const s3 = new Vector3()
const bounce = (t) => {
  // Falls, squashes, one small hop.
  if (t < 0.6) return 1 - (t / 0.6) ** 2
  const u = (t - 0.6) / 0.4
  return Math.sin(u * Math.PI) * 0.09
}

export class FoodView {
  constructor(scene) {
    this.scene = scene
    this.items = new Map()
    this.flying = []
    this.meshes = {}
    this.material = foodMaterial()
    this.blobs = false
    // The outline of the piece in reach: its shape, a little fatter, inside out.
    this.outline = new Mesh(undefined, new MeshBasicMaterial({ color: new Color('#fffbe0'), side: BackSide, fog: false }))
    this.outline.material.onBeforeCompile = (s) => {
      s.uniforms.uGrow = this.grow
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGrow;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uGrow;')
    }
    this.grow = { value: 0.05 }
    this.outline.visible = false
    this.outline.frustumCulled = false
    scene.add(this.outline)
    this.target = null
  }

  // The mesh of a kind, made when it is first seen; far = the light model.
  kind(type, far) {
    const key = far ? `${type}:far` : type
    let k = this.meshes[key]
    if (k) return k
    const max = FOODS[type].trophy ? 8 : FOODS[type].count + EXTRA
    const geo = foodGeometry(type, far).clone()
    const gold = new InstancedBufferAttribute(new Float32Array(max), 1)
    gold.setUsage(DynamicDrawUsage)
    geo.setAttribute('gold', gold)
    const mesh = new InstancedMesh(geo, this.material, max)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.castShadow = !far && !this.blobs
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.count = 0
    this.scene.add(mesh)
    return (this.meshes[key] = { mesh, gold, max, type })
  }
  // A new zone: kinds neither lying here nor carried by anybody are freed.
  setZone(types, carried) {
    const keep = new Set([...types, ...carried])
    for (const [key, k] of Object.entries(this.meshes)) {
      if (keep.has(k.type)) continue
      this.scene.remove(k.mesh)
      k.mesh.geometry.dispose()
      k.mesh.dispose()
      delete this.meshes[key]
      dropFood(k.type)
    }
    this.outline.visible = false
  }

  clear() {
    this.items.clear()
    this.flying.length = 0
    this.target = null
  }
  // info from the server; `age` = s since it appeared.
  add(info, age) {
    const old = this.items.get(info.id)
    const size = foodSize(info.type, info.kg)
    const it = { id: info.id, type: info.type, kg: info.kg, x: info.x, y: ground(info.x, info.z), z: info.z, r: info.r, golden: info.g || 0, size, t: old ? old.t : Math.min(age, 9), shake: 0, seed: (info.id * 0.618) % 1 }
    this.items.set(info.id, it)
    return it
  }
  remove(id) {
    const it = this.items.get(id)
    this.items.delete(id)
    if (this.target?.id === id) this.target = null
    return it
  }
  landed(it) {
    return it.t >= SPAWN_RULES.dropTime * 0.6
  }
  // A carried piece leaves its ants and arcs into a nest.
  fly(load, to, onDone, delay = 0) {
    this.flying.push({ type: load.type, golden: load.golden, size: load.radius, x: load.x, y: load.y, z: load.z, r: load.yaw, to, t: -delay, onDone })
  }

  // Real shadows on fast machines, soft blobs (drawn by swarm.js) on phones.
  setShadows(real) {
    this.blobs = !real
    for (const [key, k] of Object.entries(this.meshes)) k.mesh.castShadow = real && !key.endsWith(':far')
  }

  write(type, golden, x, y, z, rx, ry, rz, sx, sy, sz) {
    // Behind the camera: not drawn. Far away: the light version.
    const c = this.eye
    const dx = x - c.x
    const dz = z - c.z
    const ahead = dx * c.fx + dz * c.fz
    if (ahead < -sx * 2 - 4) return
    const d2 = dx * dx + dz * dz
    if (this.blobs && d2 < 3000) this.shade(x, z, sx * 2.5, ground(x, z))
    const k = this.kind(type, d2 > FAR2 * (0.4 + sx * 0.35) && !FOODS[type].trophy)
    const i = k.mesh.count
    if (i >= k.max) return
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s3.set(sx, sy, sz))
    m4.toArray(k.mesh.instanceMatrix.array, i * 16)
    k.gold.array[i] = golden ? 1 : 0
    k.mesh.count = i + 1
  }

  // colonies = iterable of Colony (their loads are drawn here).
  // shade(x, z, size) draws a contact shadow.
  update(dt, t, colonies, camera, shade) {
    const e4 = camera.matrixWorld.elements
    this.eye = { x: e4[12], z: e4[14], fx: -e4[8], fz: -e4[10] }
    this.shade = shade
    for (const k of Object.values(this.meshes)) k.mesh.count = 0
    this.outline.visible = false
    for (const it of this.items.values()) {
      it.t += dt
      const u = Math.min(1, it.t / SPAWN_RULES.dropTime)
      const drop = u < 1 ? bounce(u) * 14 : 0
      const squash = u > 0.55 && u < 0.8 ? Math.sin(((u - 0.55) / 0.25) * Math.PI) * 0.28 : 0
      const here = this.target === it || (this.glow === it && !this.target)
      const wiggle = here ? Math.sin(t * 9 + it.seed * 6) * 0.05 : 0
      const shake = it.shake
      it.shake = 0
      const jx = shake ? Math.sin(t * 63 + it.seed * 9) * 0.09 * shake * it.size : 0
      const jy = shake ? Math.abs(Math.sin(t * 41)) * 0.12 * shake * it.size : 0
      const float = it.golden ? 0.35 + Math.sin(t * 2 + it.seed * 6) * 0.15 : 0
      const spin = it.golden ? t * 0.9 : 0
      const y = it.y + 0.03 + drop + jy + float
      const s = it.size * (here ? 1.04 : 1)
      const rx = wiggle + (shake ? Math.sin(t * 57) * 0.09 * shake : 0)
      const rz = wiggle * 0.8 + (shake ? Math.sin(t * 49 + 2) * 0.09 * shake : 0)
      const sx = s * (1 + squash * 0.6)
      const sy = s * (1 - squash)
      this.write(it.type, it.golden, it.x + jx, y, it.z, rx, it.r + spin, rz, sx, sy, sx)
      if (here) {
        this.outline.geometry = this.kind(it.type, false).mesh.geometry
        this.grow.value = 0.055 / it.size + 0.012
        this.outline.position.set(it.x + jx, y, it.z)
        this.outline.rotation.set(rx, it.r + spin, rz, 'YXZ')
        this.outline.scale.set(sx, sy, sx)
        this.outline.visible = true
      }
    }
    for (const c of colonies) {
      for (const l of c.carried()) {
        const pop = l.t < 0.45 ? Math.sin((l.t / 0.45) * Math.PI) * 0.22 : 0
        this.write(l.type, l.golden, l.x, l.y, l.z, l.tilt * 0.6, l.yaw, l.tilt, l.radius * (1 - pop * 0.5), l.radius * (1 + pop), l.radius * (1 - pop * 0.5))
      }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]
      f.t += dt
      const u = Math.max(0, f.t / 0.55)
      if (u >= 1) {
        this.flying.splice(i, 1)
        f.onDone?.()
        continue
      }
      const k = u * u * (3 - 2 * u)
      const s = f.size * (1 - 0.72 * u ** 3)
      this.write(f.type, f.golden, f.x + (f.to.x - f.x) * k, f.y + (f.to.y - f.y) * k + Math.sin(u * Math.PI) * (4 + f.size), f.z + (f.to.z - f.z) * k, u * 5, f.r, u * 2, s, s, s)
    }
    for (const { mesh, gold } of Object.values(this.meshes)) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      gold.needsUpdate = true
    }
  }
}
