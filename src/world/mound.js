// The ant hill, level by level. Every level adds something; 3, 5, 10, 15, 20 and 25 add something big.
// buildMound(level, seed) -> one merged geometry; decorations(level, seed, only) -> the pieces one level adds
// (so a level-up can pop them in one by one). All in plot space around the mound's centre.
import { Color } from 'three'
import { at, blade, block, cyl, displace, facet, fbm3, gradient, ico, lathe, merge, mulberry32, noise, paint, seg, shade, smooth, sphere, stone, tube, withDetail } from './geo.js'
import { moundRadius } from '../game/rules.js'
import { giantFlower, toadstool, clover } from './plants.js'

const TAU = Math.PI * 2
const MAX = 25
export const moundSize = (level) => {
  const t = (Math.min(level, MAX) - 1) / (MAX - 1)
  return { r: moundRadius(level), h: 1.25 + 5.6 * t ** 0.7 }
}

// Height of the hill at a distance d (0..1 of the radius), without the lumps.
const profile = (d) => Math.max(0, 1 - d * d) ** 0.85
function hill(level, seed) {
  const { r, h } = moundSize(level)
  const g = smooth(sphere(1, level < 4 ? 20 : 26, level < 4 ? 14 : 16))
  displace(g, (v) => {
    const d = Math.min(1, Math.hypot(v.x, v.z))
    const lump = fbm3(v.x * 2.1 + seed, v.y * 2, v.z * 2.1) * 0.26 + noise(v.x * 6, v.y * 6, v.z * 6 + seed) * 0.035
    v.x *= r * (1 + lump * 0.7)
    v.z *= r * (1 + lump * 0.7)
    // Terraces once it is a real hill.
    let y = profile(d) * (v.y < 0 ? 0 : 1) * h * (1 + lump)
    if (level >= 5) y += Math.sin((y / h) * Math.PI * (level >= 15 ? 6 : 4)) * h * 0.028
    v.y = v.y < 0 ? -0.4 : y
  })
  const cz = r * 0.8
  paint(g, (x, y, z, nx, ny, nz, out) => {
    const pit = noise(x * 1.7, y * 1.7 + seed, z * 1.7)
    out.set('#6b3d20').lerp(new Color('#a5683a'), Math.min(1, Math.max(0, (y / h) * 0.75 + ny * 0.25)))
    out.multiplyScalar((0.72 + 0.28 * Math.min(1, y / (h * 0.35))) * (1 + noise(x * 3, y * 3, z * 3) * 0.12) * (pit > 0.52 ? 0.66 : 1))
    const mouth = Math.hypot(x, (y - 0.5) * 1.2, z - cz)
    if (mouth < 1.3) out.multiplyScalar(0.6)
  })
  return g
}

// A tunnel mouth: a crumbly rim around a dark hole, facing along +Z.
function mouth(size) {
  const ring = []
  const pts = []
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (i / 12)
    pts.push({ x: Math.cos(a) * size, y: Math.sin(a) * size * 0.92, z: 0 })
  }
  const rim = tube(pts, (t) => size * (0.27 + 0.05 * Math.sin(t * 21)), 7)
  paint(rim, gradient('#7a4626', '#b57646', 0, size))
  ring.push(rim)
  const dark = paint(sphere(size * 0.98, 14, 8), '#1c0d07')
  ring.push(at(dark, 0, 0, -size * 0.25, null, [1, 0.92, 0.45]))
  return merge(ring)
}

// A point on the hill at angle a (0 = +Z, the front) and distance d of the radius.
function spot(level, a, d) {
  const { r, h } = moundSize(level)
  return [Math.sin(a) * r * d, profile(Math.min(1, d)) * h * 0.94, Math.cos(a) * r * d]
}

const stalk = (h, rand, color = '#a8552a') => {
  const pts = [0, 1.5, 3].map((i) => ({ x: Math.sin(i * 0.5) * 0.12 * h * (rand() - 0.5), y: (h * i) / 3, z: i * i * 0.012 * h }))
  return paint(tube(pts, (t) => 0.11 * (1 - t * 0.55), 4), gradient('#7d3b1b', color, 0, h))
}
const leaf = (len, rand) => {
  const g = blade(len, (t) => len * 0.27 * Math.sin(Math.min(1, 0.05 + t) * Math.PI) ** 0.8 + 0.02, len * 0.18, 0.07, 4)
  paint(g, gradient('#58a51d', rand() < 0.5 ? '#b8e83e' : '#93d630', 0, len))
  return at(g, 0, 0.05, 0, [Math.PI / 2 - 0.12, 0, 0])
}
const crystal = (h, color) => {
  const g = facet(lathe([[0, 0], [h * 0.2, h * 0.08], [h * 0.24, h * 0.62], [0, h]], 6))
  return paint(g, (x, y, z, nx, ny, nz, out) => out.set(color).multiplyScalar(0.75 + Math.max(0, ny + nx * 0.4) * 0.8))
}
const pennant = (color) => {
  const g = blade(0.75, (t) => 0.32 * (1 - t) + 0.01, 0.02, 0.03, 2)
  return at(paint(g, color), 0, 0, 0, [Math.PI, 0, 0])
}

// What each level adds: (level built, rand) -> geometries.
const ADD = {
  2: (L, rand) => Array.from({ length: 7 }, (_, i) => at(stalk(1.5 + rand(), rand), ...spot(L, 1.6 + i * 0.13, 1.08), [0, rand() * 6, (rand() - 0.5) * 0.3])),
  3: (L, rand) => [
    ...Array.from({ length: 16 }, (_, i) => at(stalk(2 + rand() * 1.2, rand), ...spot(L, -0.9 - i * 0.115, 1.1 + rand() * 0.06), [0, rand() * 6, (rand() - 0.5) * 0.3])),
    ...[0.9, 2.6, 4.4].map((a) => at(leaf(2.3, rand), ...spot(L, a, 0.62), [-0.3, a, 0])),
  ],
  4: (L, rand) => Array.from({ length: 9 }, (_, i) => at(paint(stone(0.3 + rand() * 0.32, rand), '#9c96a6'), ...spot(L, 0.75 + i * 0.12, 1.08 + rand() * 0.12))),
  5: (L) => [at(toadstool(2.3, '#ef3535', 5), ...spot(L, 4.9, 1.04)), at(toadstool(1.5, '#ff5a45', 6), ...spot(L, 5.2, 1.18)), at(toadstool(1.8, '#ef3535', 8), ...spot(L, 1.25, 1.1))],
  6: (L, rand) => [0.4, 1.9, 3.4, 5.4].map((a) => at(leaf(1.9 + rand(), rand), ...spot(L, a, 0.8), [-0.5, a, 0])),
  7: (L) => {
    const [x, y, z] = spot(L, 0.75, 0.98)
    const rungs = []
    for (const s of [-0.5, 0.5]) rungs.push(at(paint(cyl(0.09, 0.09, 3.4, 6), '#a86a35'), s, 1.5, 0))
    for (let i = 0; i < 5; i++) rungs.push(at(paint(cyl(0.07, 0.07, 1.1, 6), '#c98d4e'), 0, 0.3 + i * 0.62, 0, [0, 0, Math.PI / 2]))
    return [at(merge(rungs), x, y, z, [-0.55, 0.75, 0])]
  },
  8: (L, rand) => Array.from({ length: 14 }, (_, i) => at(stalk(2.2 + rand() * 1.4, rand, '#c0662f'), ...spot(L, 2.3 + i * 0.14, 1.14 + rand() * 0.06), [0, rand() * 6, (rand() - 0.5) * 0.3])),
  9: (L) => [0.55, 2.2, 3.9, 5.7].map((a, i) => at(clover(1.1, i), ...spot(L, a, 1.12))),
  10: (L, rand) => {
    const a = -1.15
    const { r } = moundSize(L)
    const door = [at(mouth(r * 0.17), 0, 0, 0)]
    for (const s of [-1, 1]) door.push(at(paint(block(0.32, r * 0.42, 0.32, 0.06), '#ec7c25'), s * r * 0.24, r * 0.18, 0.15, [0, 0, s * -0.08]))
    door.push(at(paint(block(r * 0.62, 0.32, 0.36, 0.06), '#ec7c25'), 0, r * 0.4, 0.15, [0, 0, 0.05]))
    const p = spot(L, a, 0.88)
    return [at(merge(door), p[0], 0.1, p[2], [0, a, 0]), at(toadstool(4.4, '#ff8b2e', 10), ...spot(L, 3.7, 1.02)), at(leaf(2.8, rand), ...spot(L, 5, 0.5), [-0.3, 5, 0])]
  },
  11: (L, rand) => Array.from({ length: 12 }, (_, i) => at(paint(stone(0.34 + rand() * 0.2, rand), '#c9c2d2'), (i % 2 ? 0.75 : -0.75) + (rand() - 0.5) * 0.3, 0.1, moundSize(L).r * 0.98 + i * 0.28)),
  12: (L) => {
    const cap = lathe([[0, 1.6], [0.9, 1.35], [1.5, 0.6], [1.55, 0.1], [1.2, 0]], 14)
    paint(cap, (x, y, z, nx, ny, nz, out) => out.set('#7e4a22').multiplyScalar(0.85 + 0.3 * (Math.sin(x * 9) * Math.sin(z * 9 + y * 6))))
    const wall = paint(cyl(1.05, 1.1, 1.4, 12), '#e09a4e')
    const door = at(paint(sphere(0.45, 8, 6), '#2a1409'), 0, 0.5, 0.92, null, [0.8, 1.2, 0.4])
    return [at(merge([at(cap, 0, 1.3, 0), at(wall, 0, 0.7, 0), door]), ...spot(L, 1.75, 1.05), [0, 1.2, 0])]
  },
  13: (L, rand) => [2.9, 5.6].map((a, i) => at(giantFlower(i ? 'pink' : 'yellow', 0.3, 30 + i, true), ...spot(L, a, 1.08), [0, rand() * 6, 0])),
  14: (L) => [0.35, 0.95, 5.35, 5.95].map((a, i) => at(toadstool(1.1 + (i % 2) * 0.5, '#5fe3ff', 20 + i), ...spot(L, a, 0.99))),
  15: (L) => {
    const { h } = moundSize(L)
    const t = []
    for (let i = 0; i < 4; i++) t.push(at(paint(cyl(0.13, 0.17, 3.4, 6), '#a86a35'), (i % 2 ? 0.8 : -0.8), 1.5, i < 2 ? 0.8 : -0.8))
    t.push(at(paint(block(2.5, 0.25, 2.5, 0.06), '#c98d4e'), 0, 2.7, 0))
    for (let i = 0; i < 4; i++) t.push(at(paint(block(2.4, 0.16, 0.14, 0.03), '#a86a35'), i < 2 ? 0 : i % 2 ? 1.15 : -1.15, 3.35, i < 2 ? (i ? 1.15 : -1.15) : 0, i < 2 ? null : [0, Math.PI / 2, 0]))
    const roof = lathe([[0, 1.5], [1.9, 0], [1.8, -0.12]], 4)
    t.push(at(paint(roof, '#e2483a'), 0, 4.5, 0, [0, Math.PI / 4, 0]))
    for (const s of [-1, 1]) t.push(at(paint(cyl(0.08, 0.08, 1.4, 5), '#a86a35'), s, 3.8, s))
    return [at(merge(t), 0, h * 0.9, 0)]
  },
  16: (L) => {
    const { r, h } = moundSize(L)
    const out = []
    const colors = ['#ff4b5c', '#ffd23f', '#3d9bff', '#7be04a', '#ff7ac6']
    for (let i = 0; i < 14; i++) {
      const t = i / 13
      const a = -0.7 + t * 1.4
      out.push(at(pennant(colors[i % 5]), Math.sin(a) * r * 1.02, 2.5 + h * 0.18 - Math.sin(t * Math.PI) * 0.7, Math.cos(a) * r * 1.05, [0, a, 0]))
    }
    for (const a of [-0.72, 0.72]) out.push(at(paint(cyl(0.1, 0.12, 3.6 + h * 0.18, 6), '#a86a35'), Math.sin(a) * r * 1.03, 1.4, Math.cos(a) * r * 1.06))
    return out
  },
  17: (L, rand) => Array.from({ length: 7 }, (_, i) => at(paint(ico(0.55 + rand() * 0.15, 1), i % 3 ? '#e52b46' : '#4a68e8'), ...spot(L, 2 + (i % 4) * 0.13, 1.12 + (i > 3 ? 0.03 : 0)), null).translate(0, i > 3 ? 1.1 : 0.4, 0)),
  18: (L) => [[4.1, 2.2, '#8a6bff'], [4.3, 1.5, '#b08aff'], [3.95, 1.3, '#6fa8ff']].map(([a, s, c]) => at(crystal(s, c), ...spot(L, a, 0.98), [0.2, a, 0.15])),
  19: (L) => [1.5, 4.7].map((a, i) => at(toadstool(2.6, '#ffc21a', 40 + i), ...spot(L, a, 0.72))),
  20: (L, rand) => {
    const { h } = moundSize(L)
    const out = []
    for (let i = 0; i < 9; i++) out.push(at(at(leaf(3.6, rand), 0, 0, 0, [-0.22, 0, 0]), 0, h * 0.9 + 5.6, 0, [0, (i / 9) * TAU, 0]))
    const a = 1.15
    const p = spot(L, a, 0.88)
    out.push(at(mouth(moundSize(L).r * 0.15), p[0], 0.1, p[2], [0, a, 0]))
    return out
  },
  21: (L, rand) => Array.from({ length: 26 }, (_, i) => at(paint(stone(0.42, rand), '#f3efff'), ...spot(L, (i / 26) * TAU, 1.2))),
  22: (L) => [0.6, 2.5, 5.7].map((a, i) => at(crystal(2.6, ['#4fe0d0', '#ff7ac6', '#8fe36a'][i]), ...spot(L, a, 0.86), [0.15, a, 0.1])),
  23: (L, rand) => Array.from({ length: 5 }, (_, i) => at(giantFlower(['white', 'pink', 'yellow'][i % 3], 0.24 + rand() * 0.06, 60 + i, true), ...spot(L, 0.9 + i * 1.1, 1.14))),
  24: (L, rand) => Array.from({ length: 14 }, (_, i) => at(paint(stone(0.32 + rand() * 0.2, rand), '#ffc21a'), ...spot(L, (i / 14) * TAU + 0.2, 0.5 + rand() * 0.3))),
  25: (L) => {
    // A golden acorn on the very top.
    const { h } = moundSize(L)
    const body = paint(lathe([[0, 0], [0.7, 0.3], [1.15, 1.2], [1.1, 2], [0, 2.1]], 16), '#ffd23f')
    const cap = paint(lathe([[1.35, 1.8], [1.3, 2.3], [0.7, 2.9], [0.14, 3], [0.12, 3.6], [0, 3.6]], 16), '#ff9f1a')
    return [at(merge([body, cap]), 0, h * 0.9 + 6.2, 0)]
  },
  // Levels 26 to 50: no more room for ants, but every fifth one shows.
  30: (L, rand) => Array.from({ length: 14 }, (_, i) => at(paint(stone(0.42, rand), '#ffd23f'), ...spot(L, (i / 14) * TAU + 0.2, 1.16))),
  35: (L) => [0.9, 2.5, 3.7, 5.4].map((a, i) => at(crystal(2.8, ['#58ffd2', '#ff8fd0', '#8ee9ff', '#ffe27a'][i]), ...spot(L, a, 1.02), [0, a, 0])),
  40: (L) => [0.6, 2, 3.4, 4.8].map((a) => at(merge([paint(cyl(0.1, 0.14, 3.2, 6), '#5b3a22').translate(0, 1.6, 0), at(paint(ico(0.62, 1), (x, y, z, nx, ny, nz, out) => out.set('#ffdf6b').multiplyScalar(1.7)), 0, 3.4, 0)]), ...spot(L, a, 1.2))),
  45: (L) => [1.3, 3, 4.5, 5.9].map((a, i) => at(giantFlower(i % 2 ? 'white' : 'yellow', 0.42, 60 + i, true), ...spot(L, a, 1.14))),
  50: (L) => {
    const { r } = moundSize(L)
    return Array.from({ length: 5 }, (_, i) => at(paint(tube(Array.from({ length: 7 }, (_, k) => ({ x: Math.sin((k / 6) * Math.PI - Math.PI / 2) * r * 0.24, y: Math.cos((k / 6) * Math.PI - Math.PI / 2) * 3.4, z: 0 })), () => 0.24, 6), '#ffc21a'), Math.sin(i * 1.257 + 0.63) * r * 1.2, 0, Math.cos(i * 1.257 + 0.63) * r * 1.2, [0, i * 1.257 + 0.63, 0]))
  },
}

export function decorations(level, seed, only) {
  const make = ADD[only]
  return make ? make(level, mulberry32(seed * 31 + only)).filter(Boolean) : []
}
const phone = () => seg(100) < 100
export const buildMound = (level, seed, without = 0) => withDetail(phone() ? 0.23 : 1, () => makeMound(level, seed, without))
// Across the garden, on phones: the hill and only what shapes its outline.
const OUTLINE = new Set([5, 10, 12, 15, 18, 19, 20, 22, 25, 35, 40, 50])
export const buildFarMound = (level, seed) => withDetail(0.16, () => makeMound(level, seed, 0, OUTLINE))
function makeMound(level, seed, without, only = null) {
  const { r } = moundSize(level)
  // The hill itself stays round, however light the rest.
  const list = [withDetail(phone() ? (only ? 0.42 : 0.62) : 1, () => hill(level, seed)), at(mouth(Math.min(1.7, 0.3 + r * 0.16)), 0, 0.05, r * (0.93 + 0.09 * Math.min(1, level / 18)), [-0.18, 0, 0])]
  for (let l = 2; l <= level; l++) if (l !== without && (!only || only.has(l))) list.push(...decorations(level, seed, l))
  const g = merge(list)
  shade(g, (x, y) => 0.86 + 0.14 * Math.min(1, Math.max(0, y)))
  return g
}

// The twig nest (eggs are drawn apart, see plots.js).
export function buildNest() {
  const rand = mulberry32(8)
  const list = []
  const bowl = lathe([[0, 0.12], [1.5, 0.15], [2.2, 0.85], [2.75, 1.05], [3.1, 0.75], [2.9, 0.2], [2.2, 0], [0, 0]].reverse(), 26)
  displace(bowl, (v) => {
    const a = Math.atan2(v.z, v.x)
    v.y += Math.sin(a * 13) * 0.05
  })
  paint(bowl, (x, y, z, nx, ny, nz, out) => {
    const a = Math.atan2(z, x)
    out.set('#a9632b').lerp(new Color('#e39a4f'), 0.5 + 0.5 * Math.sin(a * 26 + y * 11))
    if (Math.hypot(x, z) < 1.9) out.multiplyScalar(0.7)
  })
  list.push(bowl)
  for (let i = 0; i < seg(44, 14); i++) {
    const a = rand() * TAU
    const d = 2.35 + rand() * 0.75
    const len = 1.5 + rand() * 1.3
    const t = cyl(0.055, 0.09, len, 5)
    paint(t, ['#8a4b1f', '#c07a38', '#e0a05a', '#9c5a28'][Math.floor(rand() * 4)])
    list.push(at(at(t, 0, 0, 0, [0, 0, Math.PI / 2 + (rand() - 0.5) * 0.35]), Math.cos(a) * d, 0.5 + rand() * 0.55, Math.sin(a) * d, [0, -a + Math.PI / 2 + (rand() - 0.5) * 0.7, 0]))
  }
  return merge(list)
}
export function buildEgg() {
  const g = smooth(sphere(0.62, 12, 9))
  displace(g, (v) => {
    v.y *= v.y > 0 ? 1.42 : 1.02
  })
  return paint(g, (x, y, z, nx, ny, nz, out) => out.setScalar(0.86 + 0.14 * Math.max(0, ny)))
}

// Shop decorations that stand in the plot's free corner.
export const PLOT_DECO = {
  flag: () => {
    const pole = at(paint(cyl(0.14, 0.18, 7.5, 8), '#e9e4d8'), 0, 3.75, 0)
    const cloth = ['#ff4b5c', '#ffd23f'].map((c, i) => at(paint(displace(block(3.4, 1, 0.12, 0.04), (v) => {
      v.z += Math.sin(v.x * 1.7) * 0.22
    }), c), 1.8, 6.8 - i, 0))
    return merge([pole, ...cloth, at(paint(sphere(0.32, 10, 8), '#ffc21a'), 0, 7.7, 0)])
  },
  lanterns: () => {
    const list = []
    for (const [x, z] of [[-1.6, 0], [1.6, 0], [0, 1.8]]) {
      list.push(at(paint(cyl(0.1, 0.13, 4, 7), '#5b3a22'), x, 2, z), at(paint(ico(0.75, 1), '#ffdf6b'), x, 4.1, z), at(paint(cyl(0.3, 0.75, 0.4, 8), '#e2483a'), x, 4.85, z))
    }
    return merge(list)
  },
  umbrella: () => {
    const top = lathe([[0, 2.1], [1.6, 1.7], [3, 0.7], [3.5, 0], [3.35, 0], [0, 1.9]], 16)
    paint(top, (x, y, z, nx, ny, nz, out) => out.set(Math.floor((Math.atan2(z, x) / TAU + 1) * 8 + 0.5) % 2 ? '#ffffff' : '#ff5a4a'))
    const rug = paint(block(5, 0.14, 4, 0.04), '#6fb8ff')
    return merge([at(paint(cyl(0.13, 0.13, 5.4, 8), '#d8c9b0'), 0, 2.7, 0), at(top, 0, 4.4, 0, [0.12, 0, 0]), at(rug, 0.6, 0.12, 0.6)])
  },
  windmill: () => {
    const list = [at(paint(cyl(0.7, 1.4, 5.4, 10), '#f3e6cf'), 0, 2.7, 0), at(paint(lathe([[0, 1.5], [1.1, 0], [0, -0.05]], 12), '#c9462f'), 0, 5.4, 0)]
    for (let i = 0; i < 4; i++) list.push(at(at(paint(block(0.75, 2.9, 0.12, 0.03), i % 2 ? '#ffffff' : '#ffd23f'), 0, 1.75, 0), 0, 5.1, 1.25, [0, 0, (i * Math.PI) / 2 + 0.4]))
    list.push(at(paint(sphere(0.3, 8, 6), '#7a4626'), 0, 5.1, 1.3))
    return merge(list)
  },
  crown: () => {
    const list = [at(paint(cyl(2, 2, 1.1, 20, 1), '#ffc21a'), 0, 1.3, 0)]
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU
      list.push(at(paint(lathe([[0, 1.7], [0.62, 0], [0, 0]], 5), '#ffd95a'), Math.sin(a) * 1.75, 1.7, Math.cos(a) * 1.75), at(paint(ico(0.3, 1), ['#ff4b5c', '#3d9bff', '#7be04a'][i % 3]), Math.sin(a) * 1.75, 3.5, Math.cos(a) * 1.75))
    }
    list.push(at(paint(cyl(2.3, 2.5, 0.75, 20), '#8a5cff'), 0, 0.38, 0))
    return merge(list)
  },
}
