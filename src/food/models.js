// Every food (and Team Lift treat) as painted geometry: standing on y = 0, footprint radius about 1, so the
// instance scale is the food's size in metres.
import { Color, CylinderGeometry, Path, PlaneGeometry, RingGeometry, Shape, TorusGeometry } from 'three'
import { at, blade, block, cyl, displace, extrude, fbm3, ico, lathe, merge, mulberry32, noise, paint, seg, shade, smooth, sphere, tube, withDetail } from '../world/geo.js'

import { LARDER } from './larder.js'

const TAU = Math.PI * 2
const C = (hex) => new Color(hex)
const mixTo = (out, hex, t) => out.lerp(C(hex), Math.min(1, Math.max(0, t)))

function leaf() {
  const g = blade(1.9, (t) => 0.62 * Math.sin(Math.min(1, 0.03 + t * 0.98) * Math.PI) ** 0.75 + 0.015, 0.5, 0.05, 10)
  paint(g, (x, y, z, nx, ny, nz, out) => {
    out.set('#6fb81c')
    mixTo(out, '#c4ee3f', y / 1.9)
    // Veins.
    if (Math.abs(x) < 0.045 || Math.sin((y - Math.abs(x) * 0.9) * 15) > 0.86) mixTo(out, '#e4f78a', 0.55)
  })
  at(g, 0, -0.85, 0)
  at(g, 0, 0.16, 0, [Math.PI / 2 - 0.1, 0, 0])
  const stem = paint(tube([{ x: 0, y: 0.14, z: -0.83 }, { x: 0.03, y: 0.2, z: -1.05 }, { x: 0.1, y: 0.32, z: -1.28 }], (t) => 0.05 - t * 0.015, 5), '#8a5a2a')
  return merge([g, stem])
}

function crumb() {
  // A broken-off corner of toast: caramel crust, pale airy inside.
  const g = smooth(ico(1, 2))
  displace(g, (v) => {
    v.multiplyScalar(0.86 + fbm3(v.x * 1.5 + 4, v.y * 1.5, v.z * 1.5, 2) * 0.55)
    v.y *= 0.72
    v.x *= 1.12
    if (v.x > 0.5) v.x = 0.5 + (v.x - 0.5) * 0.35 // the torn side
  })
  paint(g, (x, y, z, nx, ny, nz, out) => {
    out.set('#e88a1d')
    mixTo(out, '#ffb545', ny * 0.5 + 0.3)
    mixTo(out, '#fff0c9', (x - 0.42) * 7)
    if (noise(x * 5, y * 5, z * 5) > 0.42) out.multiplyScalar(x > 0.42 ? 0.86 : 0.8)
  })
  return at(g, 0, 0.55, 0, [0, 0.4, 0.12])
}

function seed() {
  const g = smooth(sphere(1, 16, 14))
  displace(g, (v) => {
    const t = (v.z + 1) / 2 // 0 blunt end .. 1 tip
    const k = Math.sin(Math.min(1, 0.09 + t * 0.95) * Math.PI) ** 0.62 * (1 - t * 0.12)
    const l = Math.hypot(v.x, v.y) || 1
    v.x = (v.x / l) * k * 0.5
    v.y = (v.y / l) * k * 0.34
    v.z *= 1.18
  })
  paint(g, (x, y, z, nx, ny, nz, out) => {
    const a = Math.atan2(y * 1.4, x)
    out.set(Math.sin(a * 6) > -0.1 ? '#36323f' : '#fbf7ee')
    if (z > 1.02 || z < -1.05) out.set('#d9cdb8')
  })
  return at(g, 0, 0.34, 0)
}

function acorn() {
  const list = []
  const nut = lathe([[0, -0.98], [0.1, -0.86], [0.42, -0.55], [0.68, -0.05], [0.72, 0.3], [0, 0.34]], 18)
  paint(nut, (x, y, z, nx, ny, nz, out) => {
    out.set('#c95f16')
    mixTo(out, '#f59a35', 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 5))
    mixTo(out, '#ffd08a', (-y - 0.6) * 1.6)
  })
  list.push(nut)
  const cap = smooth(lathe([[0.76, 0.12], [0.86, 0.2], [0.85, 0.46], [0.6, 0.78], [0.18, 0.92], [0, 0.92]], 20))
  displace(cap, (v) => {
    const a = Math.atan2(v.z, v.x)
    const k = 1 + 0.05 * Math.sin(a * 11 + v.y * 9) * Math.sin(v.y * 14)
    v.x *= k
    v.z *= k
  })
  paint(cap, (x, y, z, nx, ny, nz, out) => {
    out.set('#6e3b1c')
    mixTo(out, '#a4622f', 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 11 + y * 9))
  })
  list.push(cap, paint(tube([{ x: 0, y: 0.86, z: 0 }, { x: 0.02, y: 1.05, z: 0.03 }, { x: 0.1, y: 1.22, z: 0.05 }], () => 0.075, 6), '#7d4824'))
  return at(merge(list), 0, 0.8, 0, [1.25, 0.3, 0.1])
}

function berry() {
  // A strawberry lying on its side a little.
  const list = []
  const body = smooth(sphere(1, 20, 15))
  displace(body, (v) => {
    const t = (v.y + 1) / 2
    const k = 0.5 + 0.55 * Math.sin(Math.min(1, t * 0.86 + 0.06) * Math.PI) ** 0.8
    v.x *= k
    v.z *= k
    v.y *= 0.98
  })
  paint(body, (x, y, z, nx, ny, nz, out) => {
    out.set('#d3122b')
    mixTo(out, '#ff4350', ny * 0.4 + 0.5)
    mixTo(out, '#ff9a8a', (y - 0.72) * 3)
  })
  list.push(body)
  for (let row = 0; row < 4; row++) {
    const n = 5 + Math.round(Math.sin(((row + 1) / 5) * Math.PI) * 4)
    const y = -0.56 + row * 0.33
    const t = (y + 1) / 2
    const r = Math.sqrt(1 - y * y) * (0.5 + 0.55 * Math.sin(Math.min(1, t * 0.86 + 0.06) * Math.PI) ** 0.8)
    for (let i = 0; i < n; i++) {
      const a = ((i + row * 0.5) / n) * TAU
      const s = paint(cyl(0.012, 0.055, 0.05, 4, 1, true), '#ffe07a')
      list.push(at(at(s, 0, 0, 0, [Math.PI / 2, 0, 0]), Math.sin(a) * r * 1.0, y * 0.98, Math.cos(a) * r * 1.0, [0, a, 0]))
    }
  }
  for (let i = 0; i < 7; i++) {
    const l = blade(0.78, (t) => 0.19 * Math.sin(Math.min(1, 0.15 + t * 0.9) * Math.PI) + 0.01, 0.28, 0.04, 4)
    paint(l, (x, y, z, nx, ny, nz, out) => mixTo(out.set('#1f8a34'), '#6fd84a', y))
    list.push(at(at(l, 0, 0, 0, [1.25, 0, 0]), 0, 0.93, 0, [0, (i / 7) * TAU, 0]))
  }
  list.push(paint(tube([{ x: 0, y: 0.9, z: 0 }, { x: 0.05, y: 1.18, z: 0.02 }, { x: 0.16, y: 1.4, z: 0.04 }], () => 0.075, 6), '#3fa03a'))
  return at(merge(list), 0, 0.92, 0, [0.42, 0, 0.12])
}

function mushroom() {
  const list = []
  const stem = lathe([[0, 0], [0.36, 0], [0.4, 0.1], [0.28, 0.42], [0.26, 0.95], [0, 1]], 14)
  paint(stem, (x, y, z, nx, ny, nz, out) => mixTo(out.set('#e6d3b3'), '#fff9ea', y * 1.2))
  const skirt = paint(lathe([[0.24, 0.86], [0.45, 0.7], [0.47, 0.66], [0.25, 0.8]], 14), '#fff3da')
  const cap = lathe([[0, 0.92], [0.84, 0.82], [1.02, 0.94], [0.98, 1.16], [0.72, 1.5], [0.36, 1.7], [0, 1.75]], 22)
  paint(cap, (x, y, z, nx, ny, nz, out) => {
    if (ny < -0.2) {
      out.set('#f3dcc2').multiplyScalar(0.82 + 0.18 * Math.sin(Math.atan2(z, x) * 22))
      return
    }
    out.set('#7a34c9')
    mixTo(out, '#b06bff', (y - 0.9) * 1.1)
  })
  list.push(stem, skirt, cap)
  const rand = mulberry32(3)
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * TAU + rand() * 0.4
    const d = i === 8 ? 0 : 0.45 + (i % 2) * 0.36
    const y = i === 8 ? 1.74 : d < 0.6 ? 1.62 : 1.28
    const dot = paint(sphere(0.13 + rand() * 0.06, 8, 5), '#fff6ff')
    list.push(at(dot, Math.sin(a) * d, y, Math.cos(a) * d, null, [1, 0.55, 1]))
  }
  return merge(list)
}

function donut() {
  const list = []
  const ring = smooth(new TorusGeometry(0.66, 0.36, seg(8), seg(22, 9)))
  at(ring, 0, 0, 0, [Math.PI / 2, 0, 0])
  paint(ring, (x, y, z, nx, ny, nz, out) => {
    out.set('#d98a3a')
    mixTo(out, '#f3b765', 1 - Math.abs(y) * 4.5)
  })
  list.push(ring)
  const ice = smooth(new TorusGeometry(0.66, 0.4, seg(10), seg(26, 9)))
  at(ice, 0, 0, 0, [Math.PI / 2, 0, 0])
  displace(ice, (v) => {
    const a = Math.atan2(v.z, v.x)
    const edge = -0.02 + Math.sin(a * 5) * 0.05 + Math.sin(a * 9 + 1) * 0.05
    if (v.y < edge) {
      const d = Math.hypot(v.x, v.z)
      const k = (0.66 + (d - 0.66) * 0.8) / d
      v.x *= k
      v.z *= k
      v.y = Math.max(v.y, edge - 0.06) * 0.9
    }
  })
  paint(ice, (x, y, z, nx, ny, nz, out) => mixTo(out.set('#f0489c'), '#ff9fd2', ny * 0.6 + 0.2))
  list.push(ice)
  const rand = mulberry32(12)
  const colors = ['#ffe14d', '#59d7ff', '#ffffff', '#7be04a', '#ff5a4a', '#8a5cff']
  const count = seg(28, 0)
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rand() * 0.1
    const b = (rand() - 0.5) * 1.9
    const s = paint(cyl(0.032, 0.032, 0.15, 5), colors[i % 6])
    at(s, 0, 0, 0, [rand() * 0.4, rand() * 3, Math.PI / 2])
    list.push(at(s, Math.cos(a) * (0.66 + Math.sin(b) * 0.4), Math.cos(b) * 0.405, Math.sin(a) * (0.66 + Math.sin(b) * 0.4)))
  }
  return at(merge(list), 0, 0.36, 0)
}

function cheese() {
  // A fat wedge with round holes and a rind.
  const list = []
  const w = new Shape()
  w.moveTo(-1.05, 0)
  w.lineTo(0.72, 0.72)
  w.quadraticCurveTo(1.05, 0, 0.72, -0.72)
  w.closePath()
  for (const [x, y, r] of [[-0.28, 0.02, 0.1], [0.2, 0.24, 0.13], [0.42, -0.22, 0.17], [0.08, -0.17, 0.08]]) {
    const h = new Path()
    h.absellipse(x, y, r, r, 0, TAU, true)
    w.holes.push(h)
  }
  const body = extrude(w, 0.62, 0.06, 2, 9)
  at(body, 0, 0, 0, [-Math.PI / 2, 0, 0])
  paint(body, (x, y, z, nx, ny, nz, out) => {
    out.set(ny > 0.7 ? '#ffd83a' : '#ffc41f')
    if (x > 0.76) out.set('#f08a1c')
    const inHole = Math.abs(ny) < 0.5 && [[-0.28, -0.02, 0.1], [0.2, -0.24, 0.13], [0.42, 0.22, 0.17], [0.08, 0.17, 0.08]].some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 0.07)
    if (inHole) out.set('#d9930f')
  })
  list.push(at(body, 0, 0.07, 0))
  // Dimples on the sides.
  for (const [x, y, s, r] of [[-0.35, 0.4, 1, 0.12], [0.2, 0.26, 1, 0.15], [0.45, 0.52, 1, 0.09], [-0.2, 0.24, -1, 0.11], [0.3, 0.46, -1, 0.15]]) {
    const z = (0.427 + (x - 0) * 0.407) * s
    const d = paint(sphere(r, 10, 7), '#dd9a14')
    list.push(at(d, x, y, z + 0.035 * s, [0, s * -0.386, 0], [1, 1, 0.32]))
  }
  return merge(list)
}

// --- Team Lift treats ---------------------------------------------------------------------------------------
function melon() {
  // A half disc: striped rind around, ringed faces.
  const tone = (x, y, z, nx, ny, nz, out) => {
    const d = Math.hypot(x, y)
    out.set(d > 0.97 ? '#5fce55' : d > 0.88 ? '#f0ffd8' : '#ff3d52')
    if (Math.abs(nz) < 0.5 && ny < 0.5) out.set(Math.sin(Math.atan2(y, x) * 24) > 0.2 ? '#0f6a27' : '#2f9e3c')
  }
  const g = merge([
    paint(new CylinderGeometry(1.05, 1.05, 0.48, 28, 1, true, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), tone),
    ...[1, -1].map((k) => at(paint(new RingGeometry(0.001, 1.05, 26, 11, Math.PI, Math.PI).rotateY(k > 0 ? 0 : Math.PI), tone), 0, 0, k * 0.24)),
    paint(new PlaneGeometry(2.1, 0.48, 22, 1).rotateX(-Math.PI / 2), tone),
  ])
  const list = [g]
  const rand = mulberry32(6)
  for (let i = 0; i < 26; i++) {
    const a = Math.PI + 0.25 + rand() * (Math.PI - 0.5)
    const d = 0.25 + rand() * 0.55
    const side = i % 2 ? 1 : -1
    list.push(at(paint(sphere(0.045, 6, 5), '#2a1a16'), Math.cos(a) * d, Math.sin(a) * d, side * 0.25, [0, 0, a + Math.PI / 2], [0.7, 1.3, 0.4]))
  }
  return at(merge(list), 0, 1.02, 0, [-0.14, 0, 0])
}
function cake() {
  const list = []
  const base = lathe([[0, 0], [0.62, 0], [0.86, 0.72], [0, 0.72]], 28)
  paint(base, (x, y, z, nx, ny, nz, out) => out.set(Math.sin(Math.atan2(z, x) * 18) > 0 ? '#39b7ff' : '#1f8fe0'))
  list.push(base)
  for (const [r, y, c] of [[0.92, 0.86, '#fff1f8'], [0.72, 1.14, '#ffd9ec'], [0.48, 1.4, '#fff1f8'], [0.24, 1.6, '#ffd9ec']]) {
    const t = smooth(new TorusGeometry(r * 0.62, r * 0.4, seg(9), seg(22, 9)))
    at(t, 0, 0, 0, [Math.PI / 2, 0, 0], [1, 1, 0.75])
    list.push(at(paint(t, (x, yy, z, nx, ny, nz, out) => out.set(c).multiplyScalar(0.86 + 0.14 * ny)), 0, y, 0), at(paint(cyl(r * 0.6, r * 0.6, 0.2, 14), c), 0, y, 0))
  }
  list.push(at(paint(sphere(0.2, 12, 9), '#ef1f3a'), 0, 1.86, 0), paint(tube([{ x: 0, y: 2, z: 0 }, { x: 0.04, y: 2.2, z: 0 }, { x: 0.16, y: 2.36, z: 0 }], () => 0.03, 5), '#3f9a36'))
  const rand = mulberry32(9)
  const colors = ['#ffe14d', '#59d7ff', '#ff5a4a', '#7be04a', '#8a5cff']
  for (let i = 0; i < 34; i++) {
    const a = rand() * TAU
    const k = Math.floor(rand() * 3)
    const [r, y] = [[0.92, 0.92], [0.72, 1.2], [0.48, 1.46]][k]
    list.push(at(paint(cyl(0.028, 0.028, 0.13, 5), colors[i % 5]), Math.cos(a) * r * 0.93, y + 0.1, Math.sin(a) * r * 0.93, [rand() * 3, rand() * 3, 1.2]))
  }
  return merge(list)
}
function cookie() {
  const g = smooth(lathe([[0, 0], [0.8, 0], [1.02, 0.12], [1, 0.26], [0.72, 0.4], [0, 0.46]], 34))
  displace(g, (v) => {
    const a = Math.atan2(v.z, v.x)
    const k = 1 + noise(a * 2 + 5, 1) * 0.04
    v.x *= k
    v.z *= k
    v.y += noise(v.x * 4, 2, v.z * 4) * 0.035
  })
  paint(g, (x, y, z, nx, ny, nz, out) => {
    out.set('#c9812f')
    mixTo(out, '#efb25c', ny * 0.5 + (0.9 - Math.hypot(x, z)) * 0.6)
    out.multiplyScalar(1 + noise(x * 7, y * 7, z * 7) * 0.09)
  })
  const list = [g]
  const rand = mulberry32(4)
  for (let i = 0; i < 17; i++) {
    const d = Math.sqrt(rand()) * 0.82
    const a = i * 2.4
    list.push(at(paint(block(0.2, 0.16, 0.2, 0.04), rand() < 0.5 ? '#4a2614' : '#5f3219'), Math.cos(a) * d, 0.42 - d * d * 0.16, Math.sin(a) * d, [rand(), rand() * 3, rand()]))
  }
  return at(merge(list), 0, 0.2, 0, [0.1, 0, 0])
}

const BUILD = { ...LARDER, leaf, crumb, seed, acorn, berry, mushroom, donut, cheese, melon, cake, cookie }
const cache = {}
// Gives the memory of a kind back (its zone was left).
export function dropFood(type) {
  for (const k of [type, `${type}:far`]) {
    cache[k]?.dispose()
    delete cache[k]
  }
}
// far = the light version for pieces across the garden.
export function foodGeometry(type, far = false) {
  const key = far ? `${type}:far` : type
  return (cache[key] ??= shade(far ? withDetail(0.42, BUILD[type]) : BUILD[type](), (x, y, z, nx, ny) => 0.8 + 0.2 * Math.min(1, Math.max(0, y * 1.6 + 0.35 + ny * 0.3))))
}
