// Giant plants, each returned as a merged, painted geometry standing at the origin.
import { Color } from 'three'
import { at, blade, cyl, displace, gradient, ico, lathe, merge, mulberry32, noise, paint, shade, smooth, sphere, sway, tube } from './geo.js'

const TAU = Math.PI * 2

// A clump of towering grass blades (the "trees" of an ant's world).
export function grassClump(s, seed) {
  const rand = mulberry32(seed)
  const list = []
  const n = 6 + Math.floor(rand() * 3)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand() * 0.7
    const h = (i % 3 === 0 ? 13.5 : 9) * (0.75 + rand() * 0.45)
    const w = 0.85 + rand() * 0.35
    const g = blade(h, (t) => w * (0.82 + 0.35 * Math.sin(t * 2.4)) * (1 - t ** 3) + 0.03, 2 + rand() * 3.2, 0.42, 7)
    const tone = rand()
    paint(g, gradient(tone < 0.5 ? '#1c7a2c' : '#22893a', tone < 0.3 ? '#8fdc3c' : '#5cc43c', 0, h, 0.05))
    shade(g, (x, y) => 0.5 + 0.5 * Math.min(1, y / 4.5))
    sway(g, (x, y) => (y / 14) ** 1.7)
    at(g, Math.sin(a) * 0.75, -0.2, Math.cos(a) * 0.75, [0, a, 0])
    list.push(g)
  }
  for (let i = 0; i < 5; i++) {
    const a = rand() * TAU
    const g = blade(2 + rand() * 2.4, 0.4, 1.2, 0.18, 3)
    paint(g, gradient('#1f7d2e', '#74cf3e', 0, 3))
    sway(g, (x, y) => (y / 14) ** 1.7)
    list.push(at(g, Math.sin(a) * 1.7, -0.1, Math.cos(a) * 1.7, [0, a, 0]))
  }
  return at(merge(list), 0, 0, 0, null, s)
}

const PETALS = {
  yellow: ['#ffc400', '#ffe45c', '#c8641b'],
  pink: ['#f0359a', '#ff8fcb', '#ffc629'],
  white: ['#e9eefc', '#ffffff', '#ffc21f'],
}
// `small` = the light version for nest decorations.
export function giantFlower(color, s, seed, small = false) {
  const rand = mulberry32(seed)
  const [deep, light, heart] = PETALS[color]
  const list = []
  const H = 11.5 + rand() * 2.5
  const bendX = (rand() - 0.5) * 2.2
  const bendZ = (rand() - 0.5) * 2.2
  const path = []
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    path.push({ x: bendX * t * t, y: H * t, z: bendZ * t * t })
  }
  const swayFn = (x, y) => (Math.max(0, y) / 14) ** 1.7
  const stem = tube(small ? path.filter((_, i) => i % 4 === 0) : path, (t) => 0.46 - t * 0.14, small ? 5 : 7)
  paint(stem, gradient('#1f7f2f', '#49b63a', 0, H))
  shade(stem, (x, y) => 0.55 + 0.45 * Math.min(1, y / 4))
  sway(stem, swayFn)
  list.push(stem)
  // Leaves up the stem.
  for (let i = 0; i < (small ? 1 : 3); i++) {
    const t = 0.18 + i * 0.2
    const a = i * 2.4 + rand()
    const len = 4.4 - i * 0.7
    const leaf = blade(len, (u) => 0.95 * Math.sin(Math.min(1, u * 1.05) * Math.PI) ** 0.75 + 0.04, 1.4, 0.16, small ? 4 : 7)
    paint(leaf, gradient('#1d7a2d', '#66cc3d', 0, len))
    at(leaf, 0, 0, 0, [1.05, 0, 0])
    at(leaf, bendX * t * t, H * t, bendZ * t * t, [0, a, 0])
    sway(leaf, swayFn)
    list.push(leaf)
  }
  // The head: two rings of rounded petals and a domed heart.
  const head = []
  for (let ring = 0; ring < (small ? 1 : 2); ring++) {
    const n = 8
    for (let i = 0; i < n; i++) {
      const p = small ? sphere(1, 5, 4) : sphere(1, 7, 5)
      displace(p, (v) => {
        v.y += v.z * v.z * 0.5 // cupped
      })
      paint(p, (x, y, z, nx, ny, nz, out) => {
        out.set(deep).lerp(new Color(light), Math.min(1, Math.max(0, (z + 1) / 1.6)))
      })
      at(p, 0, 0, 1.95 - ring * 0.35, null, [0.86, 0.2, 1.65 - ring * 0.35])
      at(p, 0, ring * 0.3, 0, [-0.12 - ring * 0.3, 0, 0])
      at(p, 0, 0, 0, [0, ((i + ring * 0.5) / n) * TAU, 0])
      head.push(p)
    }
  }
  const dome = small ? sphere(1.25, 8, 5) : sphere(1.25, 12, 7)
  displace(dome, (v) => {
    v.multiplyScalar(1 + noise(v.x * 5, v.y * 5, v.z * 5) * 0.1)
    v.y *= 0.62
  })
  paint(dome, (x, y, z, nx, ny, nz, out) => out.set(heart).multiplyScalar(0.75 + Math.max(0, y) * 0.5))
  head.push(at(dome, 0, 0.4, 0))
  const h = merge(head)
  at(h, 0, 0, 0, [0.22 + rand() * 0.2, rand() * TAU, 0])
  at(h, bendX, H + 0.1, bendZ)
  sway(h, swayFn)
  list.push(h)
  // A few blades of grass at the foot.
  for (let i = 0; i < (small ? 0 : 4); i++) {
    const a = rand() * TAU
    const g = blade(1.6 + rand() * 1.8, 0.32, 1, 0.14, 3)
    paint(g, gradient('#1f7d2e', '#74cf3e', 0, 3))
    list.push(at(g, Math.sin(a) * 0.7, -0.1, Math.cos(a) * 0.7, [0, a, 0]))
  }
  return at(merge(list), 0, 0, 0, null, s)
}

// Giant tree trunk with root flares, and the canopy far above.
export function trunk(r, seed, height = 58) {
  const g = smooth(cyl(r * 0.62, r, height, 22, 12, true))
  displace(g, (v) => {
    const t = (v.y + height / 2) / height
    const a = Math.atan2(v.z, v.x)
    const flare = Math.max(0, 1 - t * 7) ** 2
    const k = 1 + flare * (0.45 + 0.4 * Math.max(0, Math.sin(a * 5 + seed))) + Math.sin(a * 9 + seed) * 0.035 + noise(a * 2 + seed, v.y * 0.12) * 0.09
    v.x *= k
    v.z *= k
    v.x += Math.sin(t * 2.2 + seed) * r * 0.35 * t
  })
  paint(g, (x, y, z, nx, ny, nz, out) => {
    const a = Math.atan2(z, x)
    out.set('#8a4a24').lerp(new Color('#6b3517'), 0.5 + 0.5 * Math.sin(a * 9 + seed + noise(x * 0.2, y * 0.15, z * 0.2) * 3))
    out.multiplyScalar(0.62 + 0.38 * Math.min(1, (y + height / 2) / 9))
  })
  return at(g, 0, height / 2 - 0.4, 0)
}
export function canopy(r, seed) {
  const rand = mulberry32(seed)
  const list = []
  for (let i = 0; i < 7; i++) {
    const a = rand() * TAU
    const d = i ? r * (0.45 + rand() * 0.5) : 0
    const s = r * (0.6 + rand() * 0.35)
    const g = smooth(ico(s, 2))
    displace(g, (v) => v.multiplyScalar(1 + noise(v.x * 0.16 + seed, v.y * 0.16, v.z * 0.16) * 0.28))
    paint(g, (x, y, z, nx, ny, nz, out) => out.set('#1f7a2e').lerp(new Color('#63c33b'), Math.max(0, ny * 0.6 + 0.4)).multiplyScalar(1 + noise(x * 0.4, y * 0.4, z * 0.4) * 0.14))
    list.push(at(g, Math.cos(a) * d, (rand() - 0.3) * r * 0.5, Math.sin(a) * d, null, [1, 0.72, 1]))
  }
  return merge(list)
}

// A toadstool. cap = colour.
export function toadstool(h, cap, seed = 1) {
  const stem = lathe([[0, 0], [h * 0.2, 0], [h * 0.15, h * 0.3], [h * 0.13, h * 0.75], [0, h * 0.78]], 10)
  paint(stem, gradient('#d9c7a3', '#fff6df', 0, h * 0.7))
  const top = lathe([[0, h * 0.68], [h * 0.42, h * 0.62], [h * 0.47, h * 0.7], [h * 0.38, h * 0.92], [h * 0.2, h * 1.04], [0, h * 1.08]], 14)
  paint(top, (x, y, z, nx, ny, nz, out) => out.set(ny < -0.2 ? '#f4e2c4' : cap))
  const list = [stem, top]
  const rand = mulberry32(seed)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rand()
    const d = i === 0 ? 0 : h * (0.2 + rand() * 0.12)
    const dot = paint(sphere(h * 0.06, 6, 4), '#fff8ea')
    list.push(at(dot, Math.cos(a) * d, h * (1.05 - (d / h) * 0.42), Math.sin(a) * d, null, [1, 0.5, 1]))
  }
  return merge(list)
}

// Low clover: three round leaves on a thin stem.
export function clover(s, seed) {
  const rand = mulberry32(seed)
  const list = []
  const h = 1.1 + rand() * 0.7
  const stem = paint(cyl(0.05, 0.07, h, 5), '#3f9e36')
  list.push(at(stem, 0, h / 2, 0))
  for (let i = 0; i < 3; i++) {
    const g = sphere(0.42, 8, 5)
    paint(g, (x, y, z, nx, ny, nz, out) => out.set('#2f9b39').lerp(new Color('#7ddb55'), Math.max(0, 1 - Math.hypot(x, z) * 2.4)))
    at(g, 0, 0, 0.42, null, [1, 0.16, 1.1])
    list.push(at(g, 0, h, 0, [-0.15, (i / 3) * TAU + rand() * 0.2, 0]))
  }
  return at(merge(list), 0, 0, 0, [0, rand() * TAU, 0], s)
}
