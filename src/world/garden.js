// The garden of the reference images: tall dirt walls with grass on top (north and west), a white picket
// fence (south and east) with the closed gate to the next area, giant plants, planks and props, and the house
// beyond. All static: merged into a few chunks with one material.
import { Color, Group, Mesh, MeshLambertMaterial, Shape } from 'three'
import { AREA } from '../config.js'
import { RAPIER, addFixed } from '../physics.js'
import { at, block, blade, cyl, displace, extrude, fbm3, gradient, ico, lathe, merge, mulberry32, noise, paint, seg, shade, smooth, sphere, stone, sway, tube } from './geo.js'
import { farMaterial, worldMaterial } from './materials.js'
import { canopy, clover, giantFlower, grassClump, toadstool, trunk } from './plants.js'
import { PlaneGeometry } from 'three'

const TAU = Math.PI * 2
const WALL_H = 21
const FENCE_H = 17
const { half } = AREA

// --- Dirt wall: a bulging face with strata, stones and roots, and a grass lip hanging over it -----------------
// `from` = where this piece sits along the whole wall, so neighbours meet without a seam.
export function dirtWall(length, seed, from) {
  const rand = mulberry32(seed)
  const n0 = Math.floor(seed / 20) * 50 + from
  const list = []
  const face = smooth(new PlaneGeometry(length, WALL_H, Math.round(length / 2.4), seg(9, 6)))
  displace(face, (v) => {
    const t = (v.y + WALL_H / 2) / WALL_H
    const X = v.x + n0
    v.z += fbm3(X * 0.09, v.y * 0.13, 0) * 4.2 + noise(X * 0.35, v.y * 0.4) * 0.7
    v.z += (1 - t) ** 2 * 3.4 - t * 0.6 // leans out at the foot
  })
  paint(face, (x, y, z, nx, ny, nz, out) => {
    const t = (y + WALL_H / 2) / WALL_H
    const X = x + n0
    const band = noise(X * 0.03, t * 6 + noise(X * 0.08) * 0.7)
    out.set('#6a3820').lerp(new Color('#a86640'), Math.min(1, Math.max(0, t * 0.7 + band * 0.55)))
    out.multiplyScalar((0.62 + 0.38 * Math.min(1, t * 3.2)) * (1 + noise(X * 0.6, y * 0.6) * 0.16) * (1 - Math.max(0, t - 0.86) * 2))
  })
  list.push(at(face, 0, WALL_H / 2 - 0.3, 0))
  for (let i = 0; i < length / 7; i++) {
    const s = stone(0.6 + rand() * 1.5, rand, 1)
    paint(s, rand() < 0.5 ? '#8e8794' : '#a59a92')
    const y = 1.5 + rand() * (WALL_H - 6)
    list.push(at(s, (rand() - 0.5) * length, y, 0.6 + (1 - y / WALL_H) ** 2 * 3, [rand() * 3, rand() * 3, 0]))
  }
  for (let i = 0; i < length / 22; i++) {
    const x = (rand() - 0.5) * length
    const pts = []
    const lean = (rand() - 0.5) * 5
    for (let k = 0; k <= 6; k++) pts.push({ x: x + lean * (k / 6) + noise(k + i * 9) * 1.2, y: WALL_H - 1 - k * (1.2 + rand() * 0.7), z: 1.4 + Math.sin(k) * 0.6 + k * 0.12 })
    list.push(paint(tube(pts, (t) => 0.42 * (1 - t * 0.85), 6), '#6a3a20'))
  }
  // The turf on top: a rounded lip with a ragged, drooping fringe.
  const lip = []
  const across = Math.round(length / 2.2)
  const turf = smooth(new PlaneGeometry(length, 14, across, 6))
  displace(turf, (v) => {
    const u = (v.y + 7) / 14 // 0 = front edge, 1 = back
    const drop = u < 0.34 ? (1 - u / 0.34) ** 1.6 * (3 + noise((v.x + n0) * 0.5) * 1.6 + noise((v.x + n0) * 1.7) * 0.9) : 0
    v.z = -u * 13 + 2.4 + Math.min(1, u / 0.34) * 0.6 - drop * 0.12
    v.y = 1.1 - drop + noise((v.x + n0) * 0.12, u * 3) * 0.8
  })
  paint(turf, (x, y, z, nx, ny, nz, out) => out.set('#1c8420').lerp(new Color('#46b91f'), Math.min(1, Math.max(0, (y + 3.2) / 4.2))).multiplyScalar(1 + noise(x * 0.5, y * 0.5, z * 0.3) * 0.16))
  lip.push(at(turf, 0, WALL_H, 0))
  for (let i = 0; i < length / 1.7; i++) {
    const h = 1.8 + rand() * 2.6
    const g = blade(h, 0.3 + rand() * 0.2, 1.2 + rand(), 0.12, 3)
    paint(g, gradient('#23881f', '#7edb3c', 0, h))
    sway(g, (x, y) => (y / 10) * 0.8)
    lip.push(at(g, (rand() - 0.5) * length, WALL_H + 0.6, 1.9 - rand() * 6, [0, (rand() - 0.5) * 1.6, 0]))
  }
  return [...list, ...lip]
}

// --- Picket fence ------------------------------------------------------------------------------------------
function picket(rand) {
  const w = 3.1
  const s = new Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, FENCE_H - 2.6)
  s.quadraticCurveTo(w / 2 - 0.1, FENCE_H - 2, 0.35, FENCE_H - 0.15)
  s.quadraticCurveTo(0, FENCE_H + 0.1, -0.35, FENCE_H - 0.15)
  s.quadraticCurveTo(-w / 2 + 0.1, FENCE_H - 2, -w / 2, FENCE_H - 2.6)
  s.closePath()
  const g = extrude(s, 0.6, 0.16, 1, 2)
  const tone = 0.93 + rand() * 0.07
  paint(g, (x, y, z, nx, ny, nz, out) => out.setRGB(1.62 * tone, 1.66 * tone, 1.8 * tone).multiplyScalar(0.62 + 0.38 * Math.min(1, y / 6) + noise(x * 2, y * 0.25) * 0.02))
  return g
}
export function fence(length, seed, gap = null) {
  const rand = mulberry32(seed)
  const list = []
  const step = 4.1
  const n = Math.floor(length / step)
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * step
    if (gap && Math.abs(x - gap.x) < gap.w) continue
    list.push(at(picket(rand), x, -0.3 + (rand() - 0.5) * 0.6, 0, [(rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.035]))
  }
  const rails = gap ? [[-length / 2, gap.x - gap.w], [gap.x + gap.w, length / 2]] : [[-length / 2, length / 2]]
  for (const [a, b] of rails) {
    for (const y of [4.6, 12]) {
      const r = block(b - a, 1.7, 0.7, 0.2)
      paint(r, (x, y, z, nx, ny, nz, out) => out.setRGB(1.35, 1.4, 1.52))
      list.push(at(r, (a + b) / 2, y, -0.55))
    }
  }
  return list
}

// The old closed gate's posts now frame the gap in the fence.
export function gate() {
  const list = []
  for (const s of [-1, 1]) {
    const post = block(2.6, 21, 2.6, 0.4)
    paint(post, gradient('#8a5a34', '#b57b48', 0, 20))
    list.push(at(post, s * 11.4, 10, 0))
    const cap = paint(smooth(sphere(1.9, 12, 8)), '#ffc93c')
    list.push(at(cap, s * 11.4, 21.6, 0))
    for (let i = 2; i < 4; i++) {
      const b = block(2.35, 14.5 - Math.abs(i - 1.5) * 0.4, 0.7, 0.18)
      paint(b, gradient(i % 2 ? '#a86f3f' : '#b97d49', i % 2 ? '#c08850' : '#cd9559', -7, 7))
      list.push(at(b, s * (1.35 + i * 2.5), 7.6, 0))
    }
    for (const y of [3.4, 11.6]) list.push(at(paint(block(5, 1.3, 0.6, 0.2), '#80502c'), s * 7.8, y, -0.6))
  }
  const beam = paint(block(26, 1.8, 1.8, 0.35), '#8a5a34')
  list.push(at(beam, 0, 19.4, 0))
  return list
}

// --- Things lying around ------------------------------------------------------------------------------------------
export const LOG_R = 1.15
export function log(len, seed) {
  const rand = mulberry32(seed)
  const g = smooth(cyl(LOG_R, LOG_R * 0.86, len, 11, 10, true))
  displace(g, (v) => {
    const k = 1 + noise(Math.atan2(v.z, v.x) * 2.2, v.y * 0.4, seed) * 0.16
    v.x *= k
    v.z *= k
    v.x += Math.sin(v.y * 0.2 + seed) * 0.25
  })
  paint(g, (x, y, z, nx, ny, nz, out) => out.set('#a0562c').lerp(new Color('#7a3c1d'), 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 7 + noise(y * 0.5, seed) * 4)).multiplyScalar(0.72 + 0.28 * Math.max(0, x * 0.6 + 0.6)))
  const list = [g]
  for (const s of [-1, 1]) {
    const r = s > 0 ? LOG_R : LOG_R * 0.86
    for (const [k, c] of [[0.98, '#e2b077'], [0.66, '#c98d52'], [0.36, '#e2b077']]) {
      const disc = paint(cyl(r * k, r * k, 0.1, 11), c)
      list.push(at(disc, Math.sin(s * len * 0.1 + seed) * 0.25, s * (len / 2 + (1 - k) * 0.1), 0))
    }
  }
  const twig = tube([{ x: 0, y: 0, z: 0 }, { x: 0.4, y: 1.4, z: 2 }, { x: 0.6, y: 2, z: 4.6 }], (t) => 0.55 - t * 0.2, 7)
  paint(twig, '#8a4823')
  list.push(at(twig, 0.2, len * (0.1 + rand() * 0.2), 0.4))
  const leaf = blade(2.4, (t) => 0.7 * Math.sin(Math.min(1, t) * Math.PI) + 0.03, 0.5, 0.1, 5)
  paint(leaf, gradient('#2f8f2c', '#86d944', 0, 2.4))
  list.push(at(leaf, 0.8, len * 0.2 + 2, 4.8, [0.6, 0.4, 0]))
  // Built standing: lay it along X, just sunk into the grass.
  return at(merge(list), 0, LOG_R * 0.82, 0, [0, 0, Math.PI / 2])
}

export function burrow(seed) {
  const list = []
  const hill = smooth(sphere(6, 18, 10))
  displace(hill, (v) => {
    v.multiplyScalar(1 + fbm3(v.x * 0.3 + seed, v.y * 0.3, v.z * 0.3) * 0.32)
    v.y *= 0.72
  })
  paint(hill, (x, y, z, nx, ny, nz, out) => out.set('#4c2817').lerp(new Color('#7d4a2b'), Math.max(0, ny)).multiplyScalar(1 + noise(x, y, z) * 0.18))
  list.push(hill)
  // The dark mouth, framed with orange sticks.
  const hole = sphere(2.7, 16, 10)
  paint(hole, '#180b06')
  list.push(at(hole, 0, 1.3, 4.1, null, [1, 1, 0.55]))
  for (const [x, y, len, rot] of [[-2.7, 1.9, 5.2, 0.06], [2.7, 1.9, 5.2, -0.06], [0, 4.4, 7, Math.PI / 2 + 0.05]]) {
    const b = block(0.95, len, 0.95, 0.2)
    paint(b, '#ec7c25')
    list.push(at(b, x, y, 5.5, [0, 0, rot]))
  }
  return merge(list)
}

function chest() {
  const list = []
  const base = paint(block(5.6, 2.6, 3.6, 0.3), '#c96a26')
  list.push(at(base, 0, 1.3, 0))
  const lid = smooth(cyl(1.85, 1.85, 5.6, 14, 1))
  paint(lid, '#e08430')
  list.push(at(lid, 0, 2.6, 0, [0, 0, Math.PI / 2], [1, 1, 0.98]))
  for (const x of [-2.2, 0, 2.2]) {
    const band = smooth(cyl(1.98, 1.98, 0.5, 14, 1))
    paint(band, '#ffcf3f')
    list.push(at(band, x, 2.6, 0, [0, 0, Math.PI / 2]))
    list.push(at(paint(block(0.5, 2.5, 3.85, 0.1), '#ffcf3f'), x, 1.3, 0))
  }
  list.push(at(paint(block(1.1, 1.3, 0.4, 0.12), '#fff2b0'), 0, 2.4, 1.95))
  return merge(list)
}

// A dropped watering can on its side, big enough to walk into.
function wateringCan() {
  const list = []
  const body = lathe([[0, 0], [4.6, 0], [4.9, 0.5], [4.6, 9], [4.9, 9.3], [4.5, 9.4], [4.2, 9], [4.4, 0.7], [0, 0.5]], 26)
  paint(body, (x, y, z, nx, ny, nz, out) => out.set('#2f9fd8').lerp(new Color('#6fd0f5'), Math.min(1, y / 9)).multiplyScalar(Math.hypot(x, z) < 4.45 ? 0.45 : 1))
  list.push(body)
  list.push(paint(tube([{ x: 4.4, y: 2, z: 0 }, { x: 8, y: 5, z: 0 }, { x: 11, y: 9, z: 0 }], (t) => 1.05 - t * 0.35, 10), '#48b4e6'))
  const rose = lathe([[0, 0], [0.8, 0], [2.1, 1.5], [2.1, 1.9], [0, 2.1]], 16)
  paint(rose, '#ffd65a')
  list.push(at(rose, 10.9, 8.9, 0, [0, 0, -0.75]))
  list.push(paint(tube([{ x: -4.4, y: 2, z: 0 }, { x: -7.6, y: 3.4, z: 0 }, { x: -7.8, y: 7, z: 0 }, { x: -4.4, y: 8.6, z: 0 }], () => 0.55, 9), '#ffd65a'))
  return at(merge(list), 0, 4.5, -3, [Math.PI / 2, 0, 0.12])
}

export function flowerPot(seed) {
  const list = []
  const pot = lathe([[0, 0], [3.6, 0], [4.9, 7.4], [5.5, 7.4], [5.6, 9.2], [4.9, 9.3], [4.7, 7.9], [0, 7.6]], 24)
  paint(pot, (x, y, z, nx, ny, nz, out) => out.set('#c85a2c').lerp(new Color('#ee8a50'), Math.min(1, y / 9)).multiplyScalar(ny > 0.5 && Math.hypot(x, z) < 4.8 ? 0.35 : 1))
  list.push(pot)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU
    const g = blade(8, (t) => 1.25 * Math.sin(Math.min(1, 0.12 + t) * Math.PI) ** 0.7 + 0.03, 5, 0.2, 7)
    paint(g, gradient('#1d7a3a', '#6fdc7a', 0, 8))
    sway(g, (x, y) => (y / 14) ** 1.5)
    list.push(at(g, Math.sin(a) * 1.6, 7.4, Math.cos(a) * 1.6, [0.12, a + seed, 0]))
  }
  return merge(list)
}

export function rock(s, seed) {
  const g = stone(2 * s, mulberry32(seed), 1, 0.75)
  paint(g, (x, y, z, nx, ny, nz, out) => out.set('#77727f').lerp(new Color('#b9b4c2'), Math.max(0, ny * 0.7 + 0.3)))
  const moss = smooth(sphere(1.5 * s, 10, 6))
  displace(moss, (v) => v.multiplyScalar(1 + noise(v.x * 1.2, v.y, v.z * 1.2 + seed) * 0.4))
  paint(moss, '#4aa83a')
  return merge([at(g, 0, 0.7 * s, 0), at(moss, 0.3 * s, 1.7 * s, 0, null, [1, 0.35, 1])])
}

// --- Beyond the fence -----------------------------------------------------------------------------------------------
function house() {
  const list = []
  const wall = paint(block(96, 62, 50, 1), gradient('#d9e4ee', '#ffffff', -30, 30, 0.02))
  list.push(at(wall, 0, 30, 0))
  const roof = new Shape()
  roof.moveTo(-58, 0)
  roof.lineTo(58, 0)
  roof.lineTo(0, 40)
  roof.closePath()
  const r = extrude(roof, 60, 1, 1)
  paint(r, (x, y, z, nx, ny, nz, out) => out.set('#2f6fb8').lerp(new Color('#4f97df'), 0.5 + 0.5 * Math.sin(y * 1.4)).multiplyScalar(nz > 0.8 ? 1.05 : 0.95))
  list.push(at(r, 0, 60, -30))
  // Door, steps, windows with green shutters, all on the garden side (+Z).
  list.push(at(paint(block(17, 36, 2, 0.6), '#fff6ea'), 0, 18, 25.4))
  list.push(at(paint(block(13, 32, 2, 0.5), '#e2262e'), 0, 16, 26.2))
  for (const x of [-3.2, 3.2]) for (const y of [9, 22]) list.push(at(paint(block(4.6, 9, 1, 0.4), '#c01b24'), x, y, 27))
  list.push(at(paint(sphere(1, 10, 8), '#ffd23f'), 5, 15.5, 27.8))
  for (let i = 0; i < 3; i++) list.push(at(paint(block(24 + i * 5, 3, 6 + i * 5, 0.5), '#aeb6c4'), 0, 6.5 - i * 3 - 5, 28 + i * 2.5))
  for (const x of [-31, 31]) {
    for (const y of [18, 46]) {
      list.push(at(paint(block(17, 18, 1.6, 0.4), '#ffffff'), x, y, 25.2))
      list.push(at(paint(block(14, 15, 1.6, 0.3), '#86d3ff'), x, y, 25.8))
      list.push(at(paint(block(1.2, 15, 1, 0.2), '#ffffff'), x, y, 26.8), at(paint(block(14, 1.2, 1, 0.2), '#ffffff'), x, y, 26.8))
      for (const s of [-1, 1]) list.push(at(paint(block(6, 18, 1.4, 0.4), '#2f8f5b'), x + s * 12.4, y, 25.6))
    }
  }
  list.push(at(paint(block(9, 30, 9, 0.8), '#b5533c'), 34, 88, -8), at(paint(block(11, 3, 11, 0.6), '#d9775b'), 34, 103, -8))
  return merge(list)
}
// Round hedges, flower balls and hills that fill the horizon.
export function backdrop() {
  const rand = mulberry32(99)
  const list = []
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU
    const d = 215 + rand() * 60
    const r = 34 + rand() * 34
    const g = smooth(ico(r, 1))
    paint(g, (x, y, z, nx, ny, nz, out) => out.set('#2f8d3c').lerp(new Color(i % 3 ? '#7fd05a' : '#5fbf6c'), Math.max(0, ny)))
    list.push(at(g, Math.cos(a) * d * 1.15, -r * 0.35, Math.sin(a) * d, null, [1.25, 0.8, 1.25]))
  }
  const colors = ['#ff4b5c', '#3d7bff', '#ffd23f', '#ff7ac6', '#ff8a3d', '#9b5cff', '#ffffff']
  for (let i = 0; i < 60; i++) {
    const south = i % 2 === 0
    const x = south ? (rand() - 0.5) * 230 : half.x + 14 + rand() * 24
    const z = south ? half.z + 14 + rand() * 24 : (rand() - 0.5) * 170
    const r = 3 + rand() * 4.5
    const bush = paint(ico(r, 1), gradient('#237a35', '#58bd4a', -r, r))
    list.push(at(bush, x, r * 0.4, z))
    for (let k = 0; k < 4; k++) {
      const b = paint(smooth(ico(1.1 + rand(), 0)), colors[Math.floor(rand() * colors.length)])
      const a = rand() * TAU
      list.push(at(b, x + Math.cos(a) * r * 0.7, r * (0.9 + rand() * 0.5), z + Math.sin(a) * r * 0.7))
    }
  }
  return merge(list)
}
export function clouds() {
  const rand = mulberry32(2024)
  const list = []
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU + rand() * 0.4
    const d = 300 + rand() * 90
    const len = 30 + rand() * 34
    const puffs = 5
    for (let p = 0; p < puffs; p++) {
      const t = p / (puffs - 1) - 0.5
      const r = (1 - Math.abs(t) * 1.1) * (13 + rand() * 8)
      const g = paint(sphere(r, 9, 6), gradient('#cfe6fb', '#ffffff', -r * 0.5, r * 0.4, 0))
      at(g, t * len, r * 0.3, (rand() - 0.5) * 9)
      list.push(at(g, Math.cos(a) * d, 85 + ((i * 37) % 60), Math.sin(a) * d, [0, -a + Math.PI / 2, 0]))
    }
  }
  return merge(list)
}

// --- Assembly --------------------------------------------------------------------------------------------------------
export function buildGarden() {
  // { x, z, geo, cast }: cut into chunks below. Only tall things cast shadows; stones, wild grass, walls and
  // the fence would cost a second drawing for nothing you can see.
  const parts = []
  const put = (geo, x, z, yaw = 0, y = 0, cast = true) => parts.push({ x, z, cast, geo: at(geo, x, y, z, [0, yaw, 0]) })
  const low = (geo, x, z) => put(geo, x, z, 0, 0, false)
  const piece = (list, x, z, yaw) => {
    for (const g of list) {
      at(g, x, 0, z, [0, yaw, 0])
      g.computeBoundingBox()
      const b = g.boundingBox
      parts.push({ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, cast: false, geo: g })
    }
  }
  // Walls in pieces, so what is off screen is not drawn.
  const cut = (total, n, make) => Array.from({ length: n }, (_, i) => [((i + 0.5) / n - 0.5) * total, make(total / n, i)])
  for (const [o, list] of cut(half.x * 2 + 26, 4, (len, i) => dirtWall(len, 21 + i, i * len))) piece(list, o, -half.z - 3.5, 0)
  for (const [o, list] of cut(half.z * 2 + 20, 3, (len, i) => dirtWall(len, 41 + i, i * len))) piece(list, -half.x - 3.5, -o, Math.PI / 2)
  const g = AREA.gate
  piece(fence(half.x * 2 + 14, 5, { x: -g.x, w: 12.6 }), 0, half.z + 1.8, Math.PI)
  piece(fence(half.z * 2 + 10, 6), half.x + 1.8, 0, -Math.PI / 2)
  piece(gate(), g.x, half.z + 1.4, Math.PI)

  AREA.props.forEach((o, i) => {
    const seed = 100 + i * 7
    if (o.kind === 'clump') put(grassClump(o.s, seed), o.x, o.z, o.yaw)
    else if (o.kind === 'flower') put(giantFlower(o.color, o.s, seed), o.x, o.z, o.yaw)
    else if (o.kind === 'log') put(log(o.len, seed), o.x, o.z, o.yaw)
    else if (o.kind === 'trunk') {
      put(trunk(o.r, i + 1), o.x, o.z)
      put(canopy(26, i + 3), o.x, o.z, 0, 58, false)
    } else if (o.kind === 'burrow') put(burrow(seed), o.x, o.z, o.yaw)
    else if (o.kind === 'chest') put(chest(), o.x, o.z, o.yaw)
    else if (o.kind === 'can') put(wateringCan(), o.x, o.z, o.yaw)
    else if (o.kind === 'pot') put(flowerPot(seed), o.x, o.z, o.yaw)
    else if (o.kind === 'rock') put(rock(o.s, seed), o.x, o.z, o.yaw)
  })

  // Plot borders: small grey stones.
  const rand = mulberry32(42)
  for (const p of AREA.plots) {
    const h = AREA.plotSize / 2
    const n = 14
    const ring = []
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < n; i++) {
        const s = stone(0.62 + rand() * 0.22, rand, 0, 0.72)
        const tone = 0.62 + rand() * 0.22
        paint(s, (x, y, z, nx, ny, nz, out) => out.setRGB(tone, tone * 0.98, tone * 1.09).multiplyScalar(0.72 + 0.28 * Math.max(0, ny)))
        const a = (side * Math.PI) / 2
        const u = -h + (i / n) * h * 2
        at(s, 0, 0.28, 0, [rand() * 3, rand() * 3, rand()], [1.25, 1, 1])
        ring.push(at(s, u * Math.cos(a) + h * Math.sin(a), 0, -u * Math.sin(a) + h * Math.cos(a)))
      }
    }
    low(merge(ring), p.x, p.z)
  }
  // The clearing: a ring of pebbles and daisies.
  const m = AREA.middle
  const ring = []
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU
    const s = paint(stone(0.45 + rand() * 0.35, rand, 0), i % 5 === 0 ? '#ffe9a8' : '#d8cfc0')
    ring.push(at(s, Math.cos(a) * m.r, 0.15, Math.sin(a) * m.r))
  }
  low(merge(ring), m.x, m.z)

  // Wild grass along the foot of the walls and the fence.
  const edge = (count, place) => {
    const n = seg(count, 12)
    for (let i = 0; i < n; i++) {
      const [x, z] = place((i + rand() * 0.8) / n)
      if (Math.abs(x - g.x) < 13 && z > half.z - 6) continue
      const tuft = []
      for (let k = 0; k < 4; k++) {
        const h = 2.4 + rand() * 4.4
        const b = blade(h, 0.34 + rand() * 0.24, 0.8 + rand() * 1.6, 0.14, 3)
        paint(b, gradient('#1c7a26', rand() < 0.4 ? '#8bdc3e' : '#55bd38', 0, h))
        shade(b, (X, y) => 0.55 + 0.45 * Math.min(1, y / 2.4))
        sway(b, (X, y) => (y / 14) ** 1.7)
        tuft.push(at(b, (rand() - 0.5) * 1.8, -0.15, (rand() - 0.5) * 1.2, [0, rand() * TAU, 0]))
      }
      low(merge(tuft), x, z)
    }
  }
  edge(34, (t) => [(t * 2 - 1) * half.x, -half.z + 0.6 + rand() * 1.4])
  edge(34, (t) => [(t * 2 - 1) * half.x, half.z - 0.4 - rand() * 1.6])
  edge(22, (t) => [-half.x + 0.6 + rand() * 1.4, (t * 2 - 1) * half.z])
  edge(22, (t) => [half.x - 0.4 - rand() * 1.6, (t * 2 - 1) * half.z])

  // Small ground cover, clear of plots.
  const free = (x, z, r) => Math.hypot(x - m.x, z - m.z) > m.r + r && !AREA.plots.some((p) => Math.abs(x - p.x) < AREA.plotSize / 2 + r && Math.abs(z - p.z) < AREA.plotSize / 2 + r)
  for (let i = 0; i < 90; i++) {
    const x = (rand() * 2 - 1) * (half.x - 3)
    const z = (rand() * 2 - 1) * (half.z - 3)
    if (!free(x, z, 1.5)) continue
    const k = rand()
    if (k < 0.6) low(clover(0.9 + rand() * 0.6, i), x, z)
    else if (k < 0.85) low(merge([0, 1, 2].map((j) => at(paint(stone(0.25 + rand() * 0.4, rand, 0), rand() < 0.5 ? '#a9a3b3' : '#8d8896'), j * 0.7 - 0.7, 0.1, rand() * 0.8))), x, z)
    else if (Math.abs(x) > half.x - 26 || Math.abs(z) > half.z - 18) put(toadstool(1.6 + rand() * 2, rand() < 0.5 ? '#ef3b3b' : '#ff9d2e', i), x, z)
  }

  // --- Chunks: a grid of merged meshes, so culling (camera and shadow) works ----------------------------
  const cols = 4
  const rows = 3
  const chunks = new Map()
  for (const p of parts) {
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(((p.x + half.x) / (half.x * 2)) * cols)))
    const cz = Math.min(rows - 1, Math.max(0, Math.floor(((p.z + half.z) / (half.z * 2)) * rows)))
    const key = (cx + cz * cols) * 2 + (p.cast ? 1 : 0)
    if (!chunks.has(key)) chunks.set(key, [])
    chunks.get(key).push(p.geo)
  }
  const root = new Group()
  for (const [key, list] of chunks) {
    const mesh = new Mesh(merge(list), worldMaterial)
    mesh.castShadow = key % 2 === 1
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    root.add(mesh)
  }
  return root
}
// Hills, the house and clouds behind every outdoor zone: made once and kept.
export function buildFar() {
  const root = new Group()
  const far = new Mesh(backdrop(), farMaterial)
  root.house = new Mesh(at(house(), half.x + 95, 0, -10, [0, -Math.PI / 2, 0]), farMaterial)
  const sky = new Mesh(clouds(), new MeshLambertMaterial({ vertexColors: true, emissive: '#bcd8f2', emissiveIntensity: 0.55, fog: false }))
  root.add(far, root.house, sky)
  root.update = (t) => (sky.rotation.y = t * 0.0016)
  return root
}

// --- Solids ------------------------------------------------------------------------------------------------------------
// Rapier colliders. `wall` ones also stop the camera; plants only stop the player (they dissolve instead).
export const CAMERA_BLOCK = 0x0002
export function gardenColliders() {
  const wall = (hx, hy, hz, x, y, z) => addFixed(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setCollisionGroups((CAMERA_BLOCK << 16) | 0xffff), { x, y, z })
  addFixed(RAPIER.ColliderDesc.cuboid(half.x + 40, 2, half.z + 40).setCollisionGroups((CAMERA_BLOCK << 16) | 0xffff), { x: 0, y: -2, z: 0 }, null, { friction: 0.9 })
  wall(half.x + 10, 30, 2, 0, 30, -half.z - 2)
  wall(half.x + 10, 30, 2, 0, 30, half.z + 2)
  wall(2, 30, half.z + 10, -half.x - 2, 30, 0)
  wall(2, 30, half.z + 10, half.x + 2, 30, 0)
  const yawQ = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
  const pole = (r, h, x, z) => addFixed(RAPIER.ColliderDesc.cylinder(h / 2, r), { x, y: h / 2, z })
  for (const o of AREA.props) {
    if (o.kind === 'clump') pole(1.35 * o.s, 9, o.x, o.z)
    else if (o.kind === 'flower') pole(0.6, 10, o.x, o.z)
    else if (o.kind === 'log') addFixed(RAPIER.ColliderDesc.roundCuboid(o.len / 2 - 0.3, LOG_R * 0.55, LOG_R * 0.55, 0.3), { x: o.x, y: LOG_R * 0.8, z: o.z }, yawQ(o.yaw))
    else if (o.kind === 'trunk') wall(o.r * 0.95, 30, o.r * 0.95, o.x, 30, o.z)
    else if (o.kind === 'burrow') pole(5, 4, o.x - Math.sin(o.yaw) * 1.2, o.z - Math.cos(o.yaw) * 1.2)
    else if (o.kind === 'chest') addFixed(RAPIER.ColliderDesc.cuboid(2.8, 2.2, 1.9), { x: o.x, y: 2.2, z: o.z }, yawQ(o.yaw))
    else if (o.kind === 'pot') pole(4.6, 9, o.x, o.z)
    else if (o.kind === 'rock') addFixed(RAPIER.ColliderDesc.ball(1.75 * o.s), { x: o.x, y: 0.5 * o.s, z: o.z })
    else if (o.kind === 'can') {
      // An open tube: two sides and the closed bottom.
      const c = Math.cos(o.yaw)
      const s = Math.sin(o.yaw)
      for (const [lx, lz, hx, hz] of [[-4.4, 1.5, 0.4, 4.6], [4.4, 1.5, 0.4, 4.6], [0, -2.8, 4.4, 0.4]]) {
        addFixed(RAPIER.ColliderDesc.cuboid(hx, 4.5, hz), { x: o.x + lx * c + lz * s, y: 4.5, z: o.z - lx * s + lz * c }, yawQ(o.yaw))
      }
    }
  }
}
