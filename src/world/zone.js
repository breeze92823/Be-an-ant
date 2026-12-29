// Builds the zone the player is in, from its entry in game/zones.js, and takes it away again: ground with terraces
// and ramps, walls, props in a few merged chunks, gates, the egg nest, the workbench, water, and all their solids.
// The yard with the plots keeps its own builders (ground.js, garden.js).
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial, PlaneGeometry } from 'three'
import { AREAS, EGGS, GATES } from '../game/data.js'
import { groundAt, rampOf } from '../game/terrain.js'
import { hazardAt } from '../game/sim.js'
import { here } from '../area.js'
import { COARSE_POINTER } from '../config.js'
import { RAPIER, addFixed, collecting, removeCollider } from '../physics.js'
import { at, blade, block, cyl, displace, fbm3, gradient, lathe, merge, mulberry32, noise, paint, shade, stone, sway, withDetail } from './geo.js'
import { CAMERA_BLOCK, buildFar, buildGarden, burrow, dirtWall, fence, flowerPot, gardenColliders, log, rock } from './garden.js'
import { buildGround, planarUv } from './ground.js'
import { worldMaterial, worldify } from './materials.js'
import { pattern } from './patterns.js'
import { clover, giantFlower, grassClump } from './plants.js'
import { HEIGHT, buildBench, buildBigEgg, buildEggNest, buildGate, buildProp, hasProp } from './props.js'

const TAU = Math.PI * 2
const WALL = { hedge: 15, cave: 24, boards: 34, paper: 38, brick: 34, tile: 38, ice: 34, house: 34 }
// What stands behind a gate, so the next zone is seen before it opens.
const LANDMARK = { beds: 'gnome', picnic: 'basket', pond: 'waterlily', blossom: 'blossomtree', porch: 'mailbox', shed: 'toolbox', living: 'lamp', play: 'castle', laundry: 'washer', attic: 'musicbox', kitchen: 'panpot', fridge: 'carton', roots: 'glowtree' }
const yawQ = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
// Which way a gate looks: from its wall into the zone.
export function gateYaw(area, end) {
  const { x: hx, z: hz } = area.half
  return [[hx + end.x, Math.PI / 2], [hx - end.x, -Math.PI / 2], [hz + end.z, 0], [hz - end.z, Math.PI]].sort((a, b) => a[0] - b[0])[0][1]
}

// --- Ground ---------------------------------------------------------------------------------------------
function quad(a, b, c, d) {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...d]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.computeVertexNormals()
  return g
}
function groundMesh(area) {
  const { half, look } = area
  const p = pattern(look.ground)
  const tint = new Color(look.tint ?? '#ffffff')
  const top = (g, k = 1) => paint(g, (x, y, z, nx, ny, nz, out) => {
    const n = noise(x * 0.05, 3, z * 0.05) * 0.6 + noise(x * 0.13, 7, z * 0.13) * 0.4
    out.copy(tint).multiplyScalar(k * (1 + n * 0.14))
  })
  const list = []
  const plane = new PlaneGeometry(half.x * 2 + 24, half.z * 2 + 24, 28, 22)
  plane.rotateX(-Math.PI / 2)
  list.push(planarUv(top(plane), 1 / p.m))
  const side = (g, along) => {
    // Seen from the side: the picture runs along the wall and up, darker than the top.
    paint(g, (x, y, z, nx, ny, nz, out) => out.copy(tint).multiplyScalar(0.5 + 0.14 * Math.min(1, y / 5)))
    const pos = g.attributes.position
    const uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) uv.set([(along ? pos.getZ(i) : pos.getX(i)) / p.m, pos.getY(i) / p.m], i * 2)
    g.setAttribute('uv', new BufferAttribute(uv, 2))
    return g
  }
  area.terraces.forEach((t, i) => {
    const g = new PlaneGeometry(t.w, t.d, 8, 6)
    g.rotateX(-Math.PI / 2)
    list.push(planarUv(top(at(g, t.x, t.h, t.z), 1.07), 1 / p.m))
    const [x0, x1, z0, z1] = [t.x - t.w / 2, t.x + t.w / 2, t.z - t.d / 2, t.z + t.d / 2]
    list.push(side(quad([x0, 0, z1], [x1, 0, z1], [x1, t.h, z1], [x0, t.h, z1]), false), side(quad([x1, 0, z0], [x0, 0, z0], [x0, t.h, z0], [x1, t.h, z0]), false))
    list.push(side(quad([x1, 0, z1], [x1, 0, z0], [x1, t.h, z0], [x1, t.h, z1]), true), side(quad([x0, 0, z0], [x0, 0, z1], [x0, t.h, z1], [x0, t.h, z0]), true))
    const r = rampOf(area, i)
    if (!r) return
    // Corners of the ramp: low edge and high edge, and its two cheeks.
    const px = r.ux ? 0 : r.w / 2
    const pz = r.uz ? 0 : r.w / 2
    const lo = [r.x - (r.ux * r.len) / 2, r.z - (r.uz * r.len) / 2]
    const hi = [r.x + (r.ux * r.len) / 2, r.z + (r.uz * r.len) / 2]
    const P = (e, s, y) => [e[0] + px * s, y, e[1] + pz * s]
    const flip = r.ux - r.uz < 0 ? 1 : -1
    list.push(planarUv(top(quad(P(lo, flip, r.low), P(lo, -flip, r.low), P(hi, -flip, r.high), P(hi, flip, r.high)), 0.98), 1 / p.m))
    for (const s of [1, -1]) {
      const c = [P(lo, s, r.low - 0.02), P(hi, s, r.low - 0.02), P(hi, s, r.high), P(lo, s, r.low)]
      list.push(side(quad(...(s * flip > 0 ? c.reverse() : c)), !!r.uz))
    }
  })
  // One geometry with its own uv (merge() from geo.js drops those).
  const g = joinUv(list)
  const mat = worldify(new MeshLambertMaterial({ map: p.map, vertexColors: true, side: 2 }), { grain: 0.14, fade: false, cloud: !look.indoor })
  const mesh = new Mesh(g, mat)
  mesh.receiveShadow = true
  mesh.userData.map = p.shared ? null : p.map
  return mesh
}
function joinUv(list) {
  let n = 0
  let m = 0
  for (const g of list) {
    n += g.attributes.position.count
    m += g.index.count
  }
  const out = new BufferGeometry()
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) {
    const a = new Float32Array(n * size)
    let o = 0
    for (const g of list) {
      a.set(g.attributes[name].array, o)
      o += g.attributes[name].array.length
    }
    out.setAttribute(name, new BufferAttribute(a, size))
  }
  const idx = new Uint32Array(m)
  let o = 0
  let base = 0
  for (const g of list) {
    for (let i = 0; i < g.index.count; i++) idx[o++] = g.index.array[i] + base
    base += g.attributes.position.count
    g.dispose()
  }
  out.setIndex(new BufferAttribute(idx, 1))
  return out
}

// --- Walls: n, s, w, e. Fences and dirt are models, the others one picture on a bent plane. ----------------------
function walls(area, put) {
  const { half, look } = area
  const flat = []
  const sides = [['n', half.x, 0, -half.z - 1.4, 0, look.wall2], ['s', half.x, 0, half.z + 1.4, Math.PI, look.wall2], ['w', half.z, -half.x - 1.4, 0, Math.PI / 2, look.wall], ['e', half.z, half.x + 1.4, 0, -Math.PI / 2, look.wall]]
  sides.forEach(([, h, x, z, yaw, kind], i) => {
    const len = h * 2 + 6
    if (kind === 'fence') return put(fence(len, 5 + i), x, z, yaw)
    if (kind === 'dirt') return put(dirtWall(len, 21 + i * 20, 0), x - Math.sin(yaw) * 4, z - Math.cos(yaw) * 4, yaw)
    const H = WALL[kind] ?? 30
    const g = new PlaneGeometry(len, H, Math.round(len / 4), 6)
    const rough = { hedge: 1.6, cave: 2.6, ice: 0.7 }[kind] ?? 0
    if (rough) displace(g, (v) => (v.z += Math.max(-0.4, fbm3(v.x * 0.16 + i * 9, v.y * 0.2) * rough * 2)))
    const m = 26
    const pos = g.attributes.position
    const uv = new Float32Array(pos.count * 2)
    for (let k = 0; k < pos.count; k++) uv.set([pos.getX(k) / m, (pos.getY(k) + H / 2) / m], k * 2)
    g.setAttribute('uv', new BufferAttribute(uv, 2))
    paint(g, (X, y, Z, nx, ny, nz, out) => out.setScalar((0.62 + 0.38 * Math.min(1, (y + H / 2) / 9)) * (0.9 + (i % 2) * 0.1)))
    flat.push(at(g, x, H / 2 - 0.4, z, [0, yaw, 0]))
    // A skirting board, or a grassy foot.
    if (['paper', 'tile', 'house', 'boards'].includes(kind)) put([paint(block(len, 3, 1, 0.25), kind === 'boards' ? '#7d5530' : '#ffffff')], x + Math.sin(yaw) * 0.4, z + Math.cos(yaw) * 0.4, yaw, 1.4)
    if (kind === 'hedge') {
      const rand = mulberry32(i + 60)
      put(Array.from({ length: Math.round(len / (COARSE_POINTER ? 7 : 3.4)) }, () => {
        const bh = 2 + rand() * 3
        const b = blade(bh, 0.34, 1, 0.12, 3)
        paint(b, gradient('#1c7a26', '#6fcf45', 0, bh))
        sway(b, (X, y) => (y / 14) ** 1.7)
        return at(b, (rand() - 0.5) * len, 0, 0.6 + rand() * 1.2, [0, rand() * TAU, 0])
      }), x, z, yaw)
    }
  })
  if (!flat.length) return null
  const kind = [look.wall, look.wall2].find((k) => WALL[k])
  const p = pattern(kind, look.color)
  const mesh = new Mesh(joinUv(flat), worldify(new MeshLambertMaterial({ map: p.map, vertexColors: true }), { grain: 0.1, fade: false, cloud: false }))
  mesh.receiveShadow = !COARSE_POINTER
  mesh.userData.map = p.shared ? null : p.map
  return mesh
}

const OWN = { clump: (o, s) => grassClump(o.s, s), flower: (o, s) => giantFlower(o.color, o.s, s), log: (o, s) => log(o.len, s), rock: (o, s) => rock(o.s, s), pot: (o, s) => at(flowerPot(s), 0, 0, 0, null, o.s), burrow: (o, s) => at(burrow(s), 0, 0, 0, null, o.s) }

// --- A zone beyond the yard ------------------------------------------------------------------------------------------
function buildZone(area) {
  const root = new Group()
  const parts = []
  const add = (geo, x, z, yaw = 0, cast = true, y = groundAt(area, x, z)) => parts.push({ x, z, cast, geo: at(geo, x, y, z, [0, yaw, 0]) })
  root.add(groundMesh(area))
  const wall = walls(area, (list, x, z, yaw, y = 0) => {
    for (const g of list) {
      at(g, x, y, z, [0, yaw, 0])
      g.computeBoundingBox()
      const b = g.boundingBox
      parts.push({ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, cast: false, geo: g })
    }
  })
  if (wall) root.add(wall)
  area.props.forEach((o, i) => {
    const make = OWN[o.kind]
    if (make) add(make(o, 100 + i * 7), o.x, o.z, o.yaw)
    else if (hasProp(o.kind)) add(buildProp(o), o.x, o.z, o.yaw, !['plate', 'lily', 'petals', 'doormat', 'planter', 'web', 'moonwindow', 'reddoor', 'washer', 'stove', 'sink'].includes(o.kind))
  })
  // Small things on the ground.
  const rand = mulberry32(area.n * 17)
  for (let i = 0; i < (COARSE_POINTER ? 22 : 46); i++) {
    const x = (rand() * 2 - 1) * (area.half.x - 3)
    const z = (rand() * 2 - 1) * (area.half.z - 3)
    if (area.props.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r || (o.w ?? 0) / 2) + 1.5)) continue
    if (['lawn', 'pond', 'blanket'].includes(area.look.ground)) add(clover(0.8 + rand() * 0.6, i), x, z, 0, false)
    else add(merge([0, 1].map((k) => at(paint(stone(0.2 + rand() * 0.32, rand, 0), ['#c8b8a0', '#e8d8b8', '#a89c94', '#d8c8d8'][(rand() * 4) | 0]), k * 0.6, 0.1, rand() * 0.6))), x, z, 0, false)
  }
  // Pads: springy discs.
  for (const p of area.pads) {
    const g = merge([paint(lathe([[0, 0.55], [p.r * 0.8, 0.5], [p.r, 0.3], [p.r, 0], [0, 0]], 24), (x, y, z, nx, ny, nz, out) => out.set(Math.floor(Math.hypot(x, z) * 1.4) % 2 ? '#ff7ac6' : '#fff0fa')), ...[0, 1, 2].map((k) => at(paint(cyl(0.14, 0.14, 1.4, 5), '#ffd23f'), Math.cos(k * 2.1) * p.r, 0.7, Math.sin(k * 2.1) * p.r))])
    add(g, p.x, p.z, 0, false)
  }
  for (const h of area.hazards) if (['steam', 'drip', 'splash', 'icicle', 'rubble'].includes(h.kind)) add(paint(lathe([[0, 0.05], [h.r * 0.45, 0.05], [h.r * 0.5, 0.16], [h.r * 0.55, 0]], 18), { steam: '#5a6a78', drip: '#7fc8e8', splash: '#dffcff', icicle: '#f4fcff', rubble: '#5a3a24' }[h.kind]), h.x, h.z, 0, false)
  if (area.egg) add(buildEggNest(), area.egg.x, area.egg.z, 0, false)
  if (area.bench) add(buildBench(), area.bench.x, area.bench.z, area.bench.yaw)
  if (area.track) {
    // Rails in a ring for the toy train.
    const list = []
    for (let i = 0; i < 44; i++) {
      const p = trainAt(i / 44)
      list.push(at(paint(block(4.6, 0.22, 0.8, 0.05), '#c98d4e'), p.x, 0.14, p.z, [0, p.yaw, 0]))
    }
    parts.push({ x: 0, z: 0, cast: false, geo: merge(list) })
  }

  // --- Chunks ---
  const chunks = new Map()
  const cols = 3
  const rows = 2
  for (const p of parts) {
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(((p.x + area.half.x) / (area.half.x * 2)) * cols)))
    const cz = Math.min(rows - 1, Math.max(0, Math.floor(((p.z + area.half.z) / (area.half.z * 2)) * rows)))
    const key = (cx + cz * cols) * 2 + (p.cast ? 1 : 0)
    if (!chunks.has(key)) chunks.set(key, [])
    chunks.get(key).push(p.geo)
  }
  for (const [key, list] of chunks) {
    const mesh = new Mesh(merge(list), worldMaterial)
    mesh.castShadow = key % 2 === 1
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    root.add(mesh)
  }
  return root
}
function zoneColliders(area) {
  const block_ = (CAMERA_BLOCK << 16) | 0xffff
  const box = (hx, hy, hz, x, y, z) => addFixed(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setCollisionGroups(block_), { x, y, z }, null, { friction: 0.9 })
  const { x: hx, z: hz } = area.half
  box(hx + 30, 2, hz + 30, 0, -2, 0)
  box(hx + 8, 30, 2, 0, 30, -hz - 2)
  box(hx + 8, 30, 2, 0, 30, hz + 2)
  box(2, 30, hz + 8, -hx - 2, 30, 0)
  box(2, 30, hz + 8, hx + 2, 30, 0)
  area.terraces.forEach((t, i) => {
    box(t.w / 2, t.h / 2, t.d / 2, t.x, t.h / 2, t.z)
    const r = rampOf(area, i)
    if (!r) return
    const px = r.ux ? 0 : r.w / 2
    const pz = r.uz ? 0 : r.w / 2
    const pts = []
    for (const s of [1, -1]) {
      const lx = r.x - (r.ux * r.len) / 2 + px * s
      const lz = r.z - (r.uz * r.len) / 2 + pz * s
      const tx = r.x + (r.ux * r.len) / 2 + px * s
      const tz = r.z + (r.uz * r.len) / 2 + pz * s
      pts.push(lx, r.low, lz, lx, r.low - 0.5, lz, tx, r.high, tz, tx, r.low - 0.5, tz)
    }
    addFixed(RAPIER.ColliderDesc.convexHull(new Float32Array(pts)).setCollisionGroups(block_), { x: 0, y: 0, z: 0 }, null, { friction: 0.9 })
  })
  for (const o of area.props) {
    if (!o.r) continue
    const y = groundAt(area, o.x, o.z)
    const h = o.kind === 'burrow' ? 4 : (HEIGHT[o.kind] ?? 12) * (o.s ?? 1)
    const r = o.kind === 'clump' ? 1.35 * o.s : o.kind === 'flower' ? 0.6 : o.r * 0.92
    addFixed(RAPIER.ColliderDesc.cylinder(h / 2, r), { x: o.x, y: y + h / 2, z: o.z })
  }
  if (area.egg) addFixed(RAPIER.ColliderDesc.cylinder(1.5, 2.9), { x: area.egg.x, y: groundAt(area, area.egg.x, area.egg.z) + 1.5, z: area.egg.z })
  if (area.bench) addFixed(RAPIER.ColliderDesc.cuboid(4.4, 2.6, 2.1), { x: area.bench.x, y: groundAt(area, area.bench.x, area.bench.z) + 2.6, z: area.bench.z }, yawQ(area.bench.yaw))
}

// --- The toy train: where it is on its round, u = 0..1. It passes each `train` hazard at that hazard's moment. ----------
const STOPS = [[0.14, -10, 14], [0.43, -20, -14], [0.71, 22, -12], [0.93, 14, 14]]
export function trainAt(u, out = {}) {
  const n = STOPS.length
  let i = STOPS.findIndex((s) => s[0] > u)
  if (i < 0) i = 0
  const P = (k) => STOPS[((k % n) + n) % n]
  const b = P(i)
  const a = P(i - 1)
  const span = (b[0] - a[0] + 1) % 1
  const t = ((u - a[0] + 1) % 1) / span
  const z = P(i - 2)
  const c = P(i + 1)
  const cr = (k) => 0.5 * (2 * a[k] + (b[k] - z[k]) * t + (2 * z[k] - 5 * a[k] + 4 * b[k] - c[k]) * t * t + (3 * a[k] - z[k] - 3 * b[k] + c[k]) * t ** 3)
  const dv = (k) => 0.5 * (b[k] - z[k] + 2 * (2 * z[k] - 5 * a[k] + 4 * b[k] - c[k]) * t + 3 * (3 * a[k] - z[k] - 3 * b[k] + c[k]) * t * t)
  out.x = cr(1)
  out.z = cr(2)
  out.yaw = Math.atan2(dv(1), dv(2))
  return out
}
function buildTrain() {
  const list = []
  for (const [i, c] of [[0, '#e8303a'], [1, '#ffd23f'], [2, '#3d9bff']]) {
    const z = -i * 5.4
    list.push(at(paint(block(3.4, i ? 2.2 : 2.6, 4.6, 0.35), c), 0, 1.9, z))
    for (const s of [-1, 1]) for (const k of [-1.4, 1.4]) list.push(at(paint(cyl(0.8, 0.8, 0.5, 14), '#2a2230'), s * 1.8, 0.85, z + k, [0, 0, Math.PI / 2]))
  }
  list.push(at(paint(block(3, 2.6, 1.8, 0.3), '#fff3d8'), 0, 4.2, -1.2), at(paint(cyl(0.5, 0.7, 1.8, 10), '#2a2230'), 0, 4, 1.2))
  return merge(list)
}

// --- The world: exactly one zone at a time ------------------------------------------------------------------------------
export class World {
  // hooks: { plots, treat, life, lawn, lighting }
  constructor(scene, hooks) {
    this.scene = scene
    this.hooks = hooks
    this.root = null
    this.colliders = []
    this.gates = []
    this.movers = []
    this.far = null
    this.area = null
    this.builtIn = 0
  }

  unload() {
    if (!this.root) return
    this.scene.remove(this.root)
    // Everything this zone made goes: geometry, its own materials and pictures.
    this.root.traverse((o) => {
      if (o === this.far || o.parent === this.far) return
      o.geometry?.dispose()
      if (o.material && o.material !== worldMaterial && !o.userData.keep) {
        o.userData.map?.dispose()
        o.material.dispose()
      }
    })
    if (this.far) this.root.remove(this.far)
    for (const c of this.colliders) removeCollider(c)
    this.colliders = []
    this.root = null
    this.gates = []
    this.movers = []
  }

  load(id) {
    if (this.area?.id === id) return
    const t0 = performance.now()
    const area = AREAS[id]
    this.unload()
    this.area = here.area = area
    const yard = area.plots.length > 0
    this.root = yard ? new Group() : buildZone(area)
    if (yard) this.root.add(buildGround(), buildGarden())
    this.colliders = collecting(() => (yard ? gardenColliders() : zoneColliders(area)))
    if (!area.look.indoor) {
      this.far ??= buildFar()
      this.far.house.visible = id !== 'porch' // there we stand in front of it
      this.root.add(this.far)
    }
    this.addGates(area)
    if (area.egg) {
      const e = Object.values(EGGS).find((x) => x.zone === id)
      this.egg = this.mover(buildBigEgg(e.look, area.n), area.egg.x, area.egg.z)
      this.egg.position.y += 0.6
    } else this.egg = null
    if (area.water) {
      const g = new PlaneGeometry(area.half.x * 2 + 6, area.half.z * 2 + 6)
      g.rotateX(-Math.PI / 2)
      this.water = new Mesh(g, new MeshLambertMaterial({ color: '#3fb8dc', transparent: true, opacity: 0.6, depthWrite: false }))
      this.root.add(this.water)
    } else this.water = null
    this.train = area.track ? this.mover(buildTrain(), 0, 0) : null
    this.shoes = area.hazards.filter((h) => h.kind === 'shoe').map((h) => ({ h, mesh: this.mover(buildProp({ kind: 'boot', s: 1.5, x: h.x }), h.x, h.z) }))
    this.scene.add(this.root)
    const { plots, treat, life, lawn, lighting } = this.hooks
    plots.setActive(yard)
    treat.setActive(yard)
    life.setArea(area)
    lawn.setArea(area)
    lighting.setZone(area.look.mood)
    this.builtIn = performance.now() - t0
  }
  mover(geo, x, z, yaw = 0) {
    const m = new Mesh(geo, worldMaterial)
    m.position.set(x, groundAt(this.area, x, z), z)
    m.rotation.y = yaw
    m.castShadow = !COARSE_POINTER
    m.receiveShadow = true
    this.root.add(m)
    return m
  }

  // Frames, what blocks them, and a glimpse of what lies behind.
  addGates(area) {
    for (const g of GATES[area.id]) {
      const { x, z } = g.end
      const yaw = gateYaw(area, g.end)
      const out = { x: x - Math.sin(yaw) * 2, z: z - Math.cos(yaw) * 2 }
      const back = (g.link.from ?? 'a') !== g.side && !g.link.shortcut // coming from there: always open
      const see = ['fence', 'hedge'].includes(Math.abs(Math.sin(yaw)) > 0.5 ? area.look.wall : area.look.wall2) || (area.plots.length > 0 && z > 0)
      const { frame, shut } = buildGate(back && g.link.kind !== 'dig' ? 'gear' : g.link.kind, see)
      const f = this.mover(frame, out.x, out.z, yaw)
      f.position.y = groundAt(area, x, z)
      const s = this.mover(shut, out.x, out.z, yaw)
      s.position.y = f.position.y
      this.gates.push({ ...g, x, z, y: f.position.y, yaw, mesh: s, open: 0, solid: null })
      const kind = LANDMARK[g.other.zone]
      if (!kind || !see || g.link.kind === 'bell') continue
      const other = AREAS[g.other.zone]
      const patch = withDetail(0.42, () => {
        const list = [at(paint(cyl(24, 24, 0.4, 20), other.look.tint ?? '#8be05a'), 0, 0, -26), at(buildProp({ kind, s: 1.3, x: 1 }), 3, 0.2, -24)]
        for (let i = 0; i < 5; i++) list.push(at(grassClump(0.9, i + 3), -14 + i * 7, 0.2, -30 - (i % 2) * 6))
        return merge(list)
      })
      const p = this.mover(patch, out.x, out.z, yaw)
      p.position.y = 0.02
      p.castShadow = false
    }
  }
  // Which ways are open for this player (each client shows its own).
  setOpen(list) {
    for (const g of this.gates) {
      if (g.moving) continue
      const open = list.includes(g.link.id)
      g.open = open ? 1 : 0
      this.poseGate(g)
    }
  }
  // 0 = shut .. 1 = open. A mound sinks in three steps, a rock rolls, a door swings away.
  poseGate(g) {
    const u = g.open
    const m = g.mesh
    m.visible = u < 1
    if (!m.visible) return
    const e = u * u * (3 - 2 * u)
    if (g.link.kind === 'dig') {
      const step = Math.floor(u * 3) / 3 + Math.max(0, (u * 3) % 1 - 0.7) * 1.1
      m.scale.set(1, Math.max(0.02, 1 - step), 1 - step * 0.35)
    } else if (g.link.kind === 'push') {
      m.position.x = g.x - Math.sin(g.yaw) * 2 + Math.cos(g.yaw) * e * 11
      m.position.z = g.z - Math.cos(g.yaw) * 2 - Math.sin(g.yaw) * e * 11
      m.rotation.z = -e * 2.4
    } else if (g.link.kind === 'gnaw' || g.link.kind === 'climb') m.scale.set(1, Math.max(0.02, 1 - e), 1)
    else m.position.y = g.y - e * 13
  }
  // Plays the opening over `seconds`; the cutscene drives it with progress(k).
  gate(id) {
    return this.gates.find((g) => g.link.id === id)
  }

  update(dt, t, now, fx) {
    this.far?.update(t)
    const a = this.area
    if (this.water) {
      const w = a.water
      this.water.position.y = w.y + Math.sin((now / 1000 / w.tide) * TAU) * 0.28 + Math.sin(t * 1.4) * 0.04
    }
    if (this.egg) {
      const k = this.shakeEgg > 0 ? (this.shakeEgg -= dt) : 0
      this.egg.rotation.z = Math.sin(t * 1.7) * 0.03 + (k > 0 ? Math.sin(t * 46) * 0.14 : 0)
      this.egg.scale.setScalar(1 + Math.sin(t * 2.1) * 0.012)
    }
    if (this.train) {
      const p = trainAt(((now / 1000) % 14) / 14)
      this.train.position.set(p.x, 0.2 + Math.abs(Math.sin(t * 14)) * 0.06, p.z)
      this.train.rotation.y = p.yaw
      if (fx && Math.random() < dt * 8 * fx.scale) fx.one({ x: p.x, y: 5, z: p.z, vy: 3, size: 1.2, life: 0.9, color: '#ffffff', shape: 'puff', drag: 1 })
    }
    for (const { h, mesh } of this.shoes ?? []) {
      const [s, k] = hazardAt(h, now)
      // High above as its shadow grows, down when it hits, up again.
      const y = s === 'warn' ? 34 * (1 - k ** 5) + (k > 0.98 ? 0 : 1) : s === 'live' ? 0 : Math.min(40, 34 * Math.min(1, ((((now / 1000 + h.at) % h.every) - h.warn - h.live) / 0.9) ** 2))
      mesh.position.y = y
      mesh.visible = y < 34
    }
  }
}
