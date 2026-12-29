// Everything that stands around in the zones beyond the yard, built in code: each kind is a function that returns
// painted geometry on y = 0 at scale 1 (its solid radius is in game/zones.js). HEIGHT = how tall it is for the physics.
import { Color, Shape } from 'three'
import { at, blade, block, cyl, displace, extrude, facet, fbm3, gradient, ico, lathe, merge, mulberry32, noise, paint, shade, smooth, sphere, stone, sway, tube } from './geo.js'
import { toadstool } from './plants.js'

const TAU = Math.PI * 2
// Short words for the usual shapes: size, colour, place, turn.
const B = (w, h, d, c, x = 0, y = 0, z = 0, r = null, bevel) => at(paint(block(w, h, d, bevel), c), x, y, z, r)
const C = (rt, rb, h, c, x = 0, y = 0, z = 0, r = null, s = 14) => at(paint(cyl(rt, rb, h, s), c), x, y, z, r)
const S = (r, c, x = 0, y = 0, z = 0, k = null, w = 14, h = 10) => at(paint(smooth(sphere(r, w, h)), c), x, y, z, null, k ?? 1)
const L = (pts, c, x = 0, y = 0, z = 0, r = null, s = 20) => at(paint(lathe(pts, s), c), x, y, z, r)
const T = (pts, r, c, s = 7) => paint(tube(pts.map(([x, y, z]) => ({ x, y, z })), r, s), c)
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i))
const wood = (a = '#a8693a', b = '#c98d4e') => (x, y, z, nx, ny, nz, out) => out.set(a).lerp(new Color(b), 0.5 + 0.5 * noise(x * 0.4, y * 0.9 + z * 0.2, z * 3))
const done = (list, h = 8, dark = 0.72) => shade(merge(list), (x, y, z, nx, ny) => dark + (1 - dark) * Math.min(1, Math.max(0, y / h) + Math.max(0, ny) * 0.35))

const PROPS = {
  planter({ w, d }) {
    const list = [B(w, 0.7, d, '#5a331e', 0, -0.12, 0, null, 0.05)]
    for (const s of [-1, 1]) list.push(B(w + 0.9, 1, 0.8, '#e0702a', 0, 0.3, (s * d) / 2), B(0.8, 1, d + 0.9, '#c85f22', (s * w) / 2, 0.3, 0))
    const rand = mulberry32(w * 31 + d)
    for (let i = 0; i < 9; i++) {
      const g = blade(1 + rand() * 1.3, 0.22, 0.5, 0.08, 3)
      paint(g, gradient('#2f8f2c', '#8be05a', 0, 2))
      sway(g, (x, y) => y * 0.05)
      list.push(at(g, (rand() - 0.5) * (w - 2), 0.2, (rand() - 0.5) * (d - 2), [0, rand() * 6, 0]))
    }
    return merge(list)
  },
  boulder() {
    const list = []
    for (let i = 0; i < 5; i++) list.push(at(paint(facet(cyl(4.2 - i * 0.72, 4.5 - i * 0.7, 1.35, 7)), i % 2 ? '#7f7d92' : '#8f8da4'), i * 0.12, 0.6 + i * 1.3, i * -0.1, [0, i * 0.5, 0]))
    list.push(C(1.1, 1.3, 0.25, '#57b53a', 0.5, 6.55, -0.3, null, 6))
    return done(list, 6)
  },
  gnome() {
    const list = [S(3.1, '#3d7bd8', 0, 3, 0, [1, 1.15, 0.9]), S(1.9, '#f2bd92', 0, 7.3, 0.4), S(0.62, '#ea8f74', 0, 7.2, 2.3)]
    list.push(L([[0, 5.6], [1.1, 3.6], [2.15, 0.4], [2.3, 0], [0, 0]], '#e2342e', 0, 8.1, 0.1, [-0.1, 0, 0.08]))
    const beard = smooth(sphere(2, 14, 10))
    displace(beard, (v) => { v.z = Math.max(-0.4, v.z); if (v.y < 0) v.y *= 1.6; v.x *= 0.95 })
    list.push(at(paint(beard, '#f7f4ee'), 0, 5.9, 0.9))
    for (const s of [-1, 1]) list.push(S(0.27, '#17131c', s * 0.72, 7.9, 2.05), S(1.35, '#5a331e', s * 1.5, 0.7, 1.1, [1, 0.6, 1.5]), S(1, '#3468bd', s * 3, 4.2, 0.6, [0.8, 1.6, 0.8]), S(0.75, '#f2bd92', s * 3.1, 2.7, 1.2))
    list.push(C(3.05, 3.1, 0.55, '#5a331e', 0, 2.4, 0, null, 18), B(1.1, 0.9, 0.4, '#ffd23f', 0, 2.4, 2.85))
    return done(list, 10)
  },
  sprinkler() {
    return done([C(1.5, 1.7, 0.5, '#4a4f5c', 0, 0.25), C(0.4, 0.5, 4, '#5ac04a', 0, 2.2), C(0.9, 0.9, 0.7, '#ffd23f', 0, 4.3), ...ring(3, (a) => at(paint(cyl(0.2, 0.28, 2.6, 8), '#3d9bff'), Math.cos(a) * 1.3, 4.5, Math.sin(a) * 1.3, [0, -a, 1.35]))], 4)
  },
  basket() {
    const g = smooth(cyl(7, 5.8, 7, 30, 9, true))
    paint(g, (x, y, z, nx, ny, nz, out) => out.set('#a86a35').lerp(new Color('#dca666'), (Math.floor((Math.atan2(z, x) / TAU) * 30) + Math.floor(y * 1.3)) % 2 ? 1 : 0.2))
    const list = [at(g, 0, 3.5, 0), C(5.8, 5.8, 0.3, '#7d4a24', 0, 0.4, 0, null, 22), T(ring(19, (a) => [Math.cos(a) * 7, 7, Math.sin(a) * 7]), () => 0.62, '#8a5228', 8)]
    list.push(T(Array.from({ length: 11 }, (_, i) => [Math.cos((i / 10) * Math.PI) * 7, 7 + Math.sin((i / 10) * Math.PI) * 6.5, 0]), () => 0.55, '#8a5228', 8))
    const cloth = smooth(sphere(6.4, 22, 9))
    displace(cloth, (v) => (v.y = Math.max(0, v.y) * 0.45 + noise(v.x * 0.6, 1, v.z * 0.6) * 0.7))
    paint(cloth, (x, y, z, nx, ny, nz, out) => out.set((Math.floor(x * 0.8 + 40) + Math.floor(z * 0.8 + 40)) % 2 ? '#e8303a' : '#fff6f0'))
    list.push(at(cloth, 0, 6.2, 0))
    return done(list, 7)
  },
  plate: () => done([L([[0, 0.16], [2.6, 0.16], [3.9, 0.62], [4.1, 0.56], [2.8, 0], [0, 0]], (x, y, z, nx, ny, nz, out) => out.set(Math.abs(Math.hypot(x, z) - 3.4) < 0.25 ? '#3d9bff' : '#fbfbff'), 0, 0, 0, null, 30)], 1, 0.85),
  bottle: () => done([L([[0, 0], [2.4, 0], [2.6, 0.5], [2.6, 7.5], [1, 10.4], [0.9, 12.6], [0, 12.6]], (x, y, z, nx, ny, nz, out) => out.set(y > 3 && y < 6.4 ? '#fff3d8' : '#e2553a').multiplyScalar(y > 6.4 ? 1.15 : 1)), C(1.15, 1.15, 1, '#ffd23f', 0, 12.9), S(1.1, '#ff5a6e', 0, 4.7, 2.2, [1, 1, 0.3])], 6),
  cup: () => done([L([[0, 0], [2, 0], [2.7, 5.4], [2.85, 5.5], [2.6, 5.5], [2, 0.6], [0, 0.6]], (x, y, z, nx, ny, nz, out) => out.set(Math.sin(Math.atan2(z, x) * 9) > 0 ? '#ff5a5f' : '#fff6f0')), C(2.45, 2.45, 0.1, '#7fe3ff', 0, 4.6), C(0.22, 0.22, 6, '#3d9bff', 0.9, 6, 0, [0, 0, -0.2], 8)], 5),
  stump() {
    const list = [at(paint(smooth(cyl(3.6, 4.6, 5, 18, 3)), wood('#7d4a24', '#a8693a')), 0, 2.4, 0), C(3.5, 3.5, 0.25, '#e2b077', 0, 4.95), C(2.3, 2.3, 0.3, '#c98d52', 0, 4.98), C(1.1, 1.1, 0.35, '#e2b077', 0, 5)]
    list.push(at(toadstool(2.4, '#ff8b2e', 3), 3.6, 1, 1.8, [0.3, 0, -0.5]), at(toadstool(1.7, '#ff8b2e', 4), 4.2, 0, 0))
    return done(list, 5)
  },
  crystal: () => done([[0, 0, 5, '#8a5cff', 0], [1.5, 0.4, 3.2, '#b08aff', -0.35], [-1.3, 0.7, 3.6, '#6fa8ff', 0.3], [0.3, -1.4, 2.6, '#58ffd2', -0.1]].map(([x, z, h, c, r]) => at(facet(lathe([[0, 0], [h * 0.22, h * 0.05], [h * 0.25, h * 0.62], [0, h]], 6)), x, 0, z, [0, x, r])).map((g, i) => paint(g, (x, y, z, nx, ny, nz, out) => out.set(['#8a5cff', '#b08aff', '#6fa8ff', '#58ffd2'][i]).multiplyScalar(0.9 + Math.max(0, ny + nx * 0.4))))),
  rootpillar({ x = 0 }) {
    const list = []
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + x
      list.push(paint(tube(Array.from({ length: 8 }, (_, k) => ({ x: Math.cos(a + k * 0.5) * (2.6 - Math.sin((k / 7) * Math.PI) * 1.7), y: k * 3.4 - 0.5, z: Math.sin(a + k * 0.5) * (2.6 - Math.sin((k / 7) * Math.PI) * 1.7) })), (t) => 0.95 - Math.sin(t * Math.PI) * 0.35, 8), wood('#6b3d20', '#a8693a')))
    }
    return done(list, 12, 0.6)
  },
  glowtree: () => {
    const list = []
    for (const [x, z, h, c] of [[0, 0, 9, '#58ffd2'], [2, 1, 5.5, '#7fd8ff'], [-1.7, 1.2, 4.4, '#8effa8']]) {
      const g = toadstool(h, c, h)
      const col = g.attributes.color
      const pos = g.attributes.position
      for (let i = 0; i < col.count; i++) if (pos.getY(i) > h * 0.6) col.setXYZ(i, col.getX(i) * 1.7, col.getY(i) * 1.7, col.getZ(i) * 1.7)
      list.push(at(g, x, 0, z))
    }
    return merge(list)
  },
  geode() {
    const shell = smooth(sphere(7, 20, 14))
    displace(shell, (v) => { v.multiplyScalar(1 + fbm3(v.x * 0.3, v.y * 0.3, v.z * 0.3) * 0.25); if (v.z > 2.6) v.z = 2.6 - (v.z - 2.6) * 1.3 })
    paint(shell, (x, y, z, nx, ny, nz, out) => out.set(nz > 0.3 && Math.hypot(x, y) < 5.6 ? '#b57bff' : '#6a5f74').multiplyScalar(1 + noise(x, y, z) * 0.2))
    const list = [at(shell, 0, 5, 0)]
    const rand = mulberry32(8)
    for (let i = 0; i < 16; i++) {
      const a = rand() * TAU
      const d = Math.sqrt(rand()) * 4
      const h = 1.6 + rand() * 2.6
      const g = facet(lathe([[0, 0], [h * 0.2, 0], [h * 0.22, h * 0.7], [0, h]], 6))
      list.push(at(paint(g, i % 3 ? '#c98aff' : '#8ee9ff'), Math.cos(a) * d, 5 + Math.sin(a) * d, 0.4, [Math.PI / 2 + Math.sin(a) * -0.4, 0, Math.cos(a) * -0.4], 1.1))
    }
    return done(list, 4)
  },
  lily: () => {
    const g = lathe([[0, 0.24], [4.2, 0.2], [4.6, 0.42], [4.5, 0.1], [0, 0]], 26)
    paint(g, (x, y, z, nx, ny, nz, out) => out.set('#2f9b4a').lerp(new Color('#8be05a'), Math.abs(Math.sin(Math.atan2(z, x) * 7)) < 0.12 ? 1 : 0.25 + Math.hypot(x, z) * 0.06))
    return at(g, 0, 0.32, 0)
  },
  reed: ({ x = 0 }) => {
    const rand = mulberry32(Math.abs(x * 7) + 3)
    const list = []
    for (let i = 0; i < 7; i++) {
      const h = 8 + rand() * 6
      const g = blade(h, 0.32, 1.5 + rand() * 2, 0.12, 6)
      paint(g, gradient('#2f7f3a', '#9bd84a', 0, h))
      sway(g, (X, y) => (y / 14) ** 1.7)
      list.push(at(g, (rand() - 0.5) * 2.4, 0, (rand() - 0.5) * 2.4, [0, rand() * TAU, 0]))
    }
    for (let i = 0; i < 2; i++) list.push(C(0.13, 0.16, 9, '#5f9b3a', i - 0.5, 4.5, i * 0.6, null, 6), C(0.45, 0.45, 2.4, '#7d4a24', i - 0.5, 9.6, i * 0.6, null, 10))
    return done(list, 5, 0.55)
  },
  waterlily() {
    const list = [at(PROPS.lily(), 0, 0, 0, null, [1.5, 1, 1.5])]
    for (let row = 0; row < 3; row++) list.push(...ring(9 - row * 2, (a) => {
      const g = blade(5.2 - row * 0.9, (t) => 1.25 * Math.sin(Math.min(1, 0.08 + t) * Math.PI) ** 0.7 + 0.03, 1.4, 0.2, 6)
      paint(g, gradient(row ? '#ff8fc4' : '#ff5fa8', '#fff0f8', 0, 4.6))
      return at(at(g, 0, 0, 0.7, [1.15 - row * 0.4, 0, 0]), 0, 0.9, 0, [0, a + row * 0.3, 0])
    }))
    list.push(S(1.1, '#ffd23f', 0, 1.7, 0, [1, 0.8, 1]))
    return merge(list)
  },
  stone: () => done([at(paint(stone(2.2, mulberry32(4), 1), '#8f94a4'), 0, 0.9, 0), at(paint(stone(1.2, mulberry32(9), 1), '#7f8494'), 1.7, 0.4, 0.8), S(1.3, '#4aa83a', -0.2, 2.1, 0, [1, 0.35, 1])], 2.5),
  blossomtree() {
    const list = [paint(tube([{ x: 0, y: -0.5, z: 0 }, { x: 0.7, y: 5, z: 0.3 }, { x: -0.5, y: 11, z: 0 }, { x: 0.6, y: 17, z: 0.4 }], (t) => 3.6 - t * 2, 12), wood('#6b3a2e', '#9a5f4a'))]
    for (const [a, h] of [[0.4, 10], [2.4, 12], [4.3, 11]]) list.push(paint(tube([{ x: 0, y: h, z: 0 }, { x: Math.cos(a) * 5, y: h + 4, z: Math.sin(a) * 5 }, { x: Math.cos(a) * 9, y: h + 6, z: Math.sin(a) * 9 }], (t) => 1.3 - t * 0.8, 8), '#7d4a3a'))
    const rand = mulberry32(5)
    for (let i = 0; i < 11; i++) {
      const a = rand() * TAU
      const d = i ? 4 + rand() * 7 : 0
      const r = 4 + rand() * 2.6
      const g = smooth(ico(r, 2))
      displace(g, (v) => v.multiplyScalar(1 + noise(v.x * 0.5 + i, v.y * 0.5, v.z * 0.5) * 0.3))
      paint(g, (x, y, z, nx, ny, nz, out) => out.set('#f277ae').lerp(new Color('#ffd4ea'), Math.min(1, Math.max(0, ny * 0.6 + 0.45 + noise(x, y, z) * 0.3))))
      sway(g, () => 0.25)
      list.push(at(g, Math.cos(a) * d, 18 + rand() * 6, Math.sin(a) * d, null, [1, 0.75, 1]))
    }
    return merge(list)
  },
  petals: ({ x = 0 }) => {
    const rand = mulberry32(Math.abs(x) + 21)
    return merge(Array.from({ length: 26 }, () => at(paint(sphere(0.55, 6, 4), rand() < 0.5 ? '#ff9ac8' : '#ffd0e6'), (rand() - 0.5) * 9, 0.08 + rand() * 0.3, (rand() - 0.5) * 9, [rand(), rand() * 6, 0], [1, 0.16, 0.6])))
  },
  beehive() {
    const list = [C(0.6, 0.8, 4, '#8a5a34', 0, 2)]
    for (let i = 0; i < 6; i++) list.push(L([[0, 0], [2.2 + Math.sin(((i + 0.8) / 6.6) * Math.PI) * 1.3, 0.15], [2.3 + Math.sin(((i + 0.8) / 6.6) * Math.PI) * 1.4, 0.75], [2 + Math.sin(((i + 0.8) / 6.6) * Math.PI) * 1.2, 1.3], [0, 1.35]], i % 2 ? '#ffb52e' : '#e89a1f', 0, 3.6 + i * 1.15, 0))
    list.push(S(0.95, '#3a2010', 0, 6.2, 3, [1, 1, 0.5]))
    return done(list, 8)
  },
  toolbox() {
    const list = [B(15, 7, 8, '#d8342e', 0, 3.6), B(15.4, 1, 8.4, '#a8221e', 0, 7.4), T([[-4, 7.6, 0], [-4, 10.4, 0], [4, 10.4, 0], [4, 7.6, 0]], () => 0.6, '#c9d4e4', 8)]
    for (const x of [-4.6, 0, 4.6]) list.push(B(1.6, 2, 0.6, '#ffd23f', x, 6.2, 4.2))
    list.push(B(11, 2.4, 0.3, '#fff3d8', 0, 3, 4.1), C(0.45, 0.45, 9, '#c9d4e4', 5.5, 9, -2, [0.3, 0, 0.5], 8), B(1.6, 3.6, 1.6, '#ffb52e', 7.4, 12.6, -0.8, [0.3, 0, 0.5]))
    return done(list, 7)
  },
  bucket: () => done([L([[0, 0], [2.6, 0], [3.5, 5.8], [3.7, 6], [3.3, 6], [2.5, 0.6], [0, 0.6]], (x, y, z, nx, ny, nz, out) => out.set(y > 2.4 && y < 3.2 ? '#ffffff' : '#3d9bff')), T(Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * 3.5, 5.6 - Math.sin((i / 8) * Math.PI) * 1.2, Math.sin((i / 8) * Math.PI) * 3.6]), () => 0.16, '#c9d4e4', 5)], 5),
  hammer: () => done([paint(tube([{ x: 0, y: 1, z: -7 }, { x: 0, y: 1.1, z: 6 }], () => 0.75, 9), wood()), B(6.4, 2.4, 2.4, '#7f8a9c', 0, 1.3, 7), C(1.5, 1.5, 1.2, '#a8b4c8', 3.6, 1.3, 7, [0, 0, Math.PI / 2])], 2),
  paintcan: ({ x = 0 }) => {
    const c = x > 15 ? '#3d9bff' : '#ff5a8c'
    const puddle = lathe([[0, 0.1], [3.6, 0.08], [4, 0.02], [0, 0]], 18)
    displace(puddle, (v) => { const k = 1 + Math.sin(Math.atan2(v.z, v.x) * 3) * 0.25; v.x *= k; v.z *= k })
    return merge([done([C(2.7, 2.7, 5.4, '#c9d4e4', 0, 2.8, 0, null, 20), C(2.85, 2.85, 0.4, '#a8b4c8', 0, 5.5, 0, null, 20), C(2.4, 2.4, 0.1, c, 0, 5.75), B(4, 2.4, 0.3, c, 0, 2.8, 2.6)], 5), at(paint(puddle, c), 3, 0, 3)])
  },
  spool: ({ x = 0 }) => done([C(2.5, 2.5, 0.7, '#e2b077', 0, 0.4), C(2.5, 2.5, 0.7, '#e2b077', 0, 4.8), ...Array.from({ length: 7 }, (_, i) => C(1.95, 1.95, 0.6, x > -20 ? (i % 2 ? '#ff5a6e' : '#e8404f') : i % 2 ? '#4aa8ff' : '#3a8fe0', 0, 1 + i * 0.55))], 5),
  boot() {
    const leg = smooth(cyl(2.5, 2.6, 7.4, 18, 4))
    displace(leg, (v) => (v.x += noise(v.y * 0.6, v.z) * 0.25))
    const foot = smooth(sphere(2.7, 16, 10))
    displace(foot, (v) => { v.z *= 1.7; v.y = Math.max(-1.5, v.y * 0.95) })
    return done([at(paint(leg, '#e8a02e'), 0, 6.4, -1.4), at(paint(foot, '#e8a02e'), 0, 2.1, 1), B(5.4, 0.9, 9, '#5a3a24', 0, 0.45, 1.1), C(2.8, 2.8, 0.8, '#ffc65a', 0, 10, -1.4), S(2.3, '#3a2010', 0, 10, -1.4, [1, 0.25, 1])], 8)
  },
  mailbox: () => done([B(1.5, 9, 1.5, '#fff6ea', 0, 4.5), at(paint(smooth(cyl(2.2, 2.2, 5.6, 18, 1)), '#3d7bff'), 0, 11, 0, [Math.PI / 2, 0, 0]), B(4.4, 2.2, 5.6, '#3d7bff', 0, 9.9), B(0.4, 3, 1.2, '#e2262e', 2.5, 12.6, -1), B(3, 0.5, 0.4, '#ffd23f', 0, 10.6, 2.95)], 9),
  doormat: () => done([B(15, 0.35, 8, '#c98d4e', 0, 0.15, 0, null, 0.1), B(13.4, 0.4, 6.4, '#8a5a34', 0, 0.16, 0, null, 0.1), ...[-4, 0, 4].map((x) => S(1.2, '#e2b077', x, 0.32, 0, [1, 0.1, 1]))], 1, 0.9),
  reddoor() {
    const list = [B(20, 32, 1.6, '#fff6ea', 0, 16, -0.6), B(15, 28, 1.8, '#e2262e', 0, 14, 0.3)]
    for (const x of [-3.7, 3.7]) for (const y of [7.4, 19.6]) list.push(B(5.4, 9.4, 0.7, '#c01b24', x, y, 1.3))
    list.push(S(1.05, '#ffd23f', 5.8, 13, 2), C(1.6, 1.6, 0.5, '#ffd23f', 11.6, 15, 0.5, [Math.PI / 2, 0, 0]), S(0.7, '#ffffff', 11.6, 15, 0.9, [1, 1, 0.5]), B(3.4, 0.7, 0.8, '#ffd23f', 0, 13.4, 1.6))
    list.push(...ring(3, (a) => C(1.25, 1.25, 0.5, '#c98a2a', Math.cos(a) * 1.9, 24.8 + Math.sin(a) * 1.9, 1.5, [Math.PI / 2, 0, 0], 9)))
    list.push(B(24, 2.6, 2.6, '#fff6ea', 0, 33, 0))
    return done(list, 14, 0.8)
  },
  pumpkinlamp() {
    const g = smooth(sphere(3, 26, 12))
    displace(g, (v) => { const k = 1 + Math.abs(Math.sin(Math.atan2(v.z, v.x) * 5)) * 0.14; v.x *= k; v.z *= k; v.y *= 0.82 })
    paint(g, (x, y, z, nx, ny, nz, out) => out.set('#ff8a1f').lerp(new Color('#e05a10'), 1 - Math.abs(Math.sin(Math.atan2(z, x) * 5))))
    const glow = (a) => (x, y, z, nx, ny, nz, out) => out.set(a).multiplyScalar(1.9)
    return merge([done([at(g, 0, 2.4, 0), C(0.35, 0.5, 1.4, '#4f8f3a', 0, 5.2, 0, [0, 0, 0.2])], 4), ...[-1, 1].map((s) => S(0.55, glow('#ffd23f'), s * 1.1, 3, 2.85, [1, 1, 0.35])), S(0.9, glow('#ffd23f'), 0, 1.7, 2.9, [1.5, 0.5, 0.3])])
  },
  sofa() {
    const list = [B(66, 24, 7, '#3f7f8f', 0, 12, 0, null, 2), ...[-22, 0, 22].map((x) => B(20.5, 13, 4, '#5aa8b8', x, 14, 4.2, null, 1.8))]
    for (const s of [-1, 1]) list.push(B(6, 18, 22, '#36707f', s * 35.5, 9, 7, null, 2))
    list.push(...[-22, 0, 22].flatMap((x) => [S(0.7, '#ffd23f', x, 14, 6.4)]))
    return done(list, 16, 0.65)
  },
  cushion: ({ x = 0 }) => {
    const g = smooth(sphere(3.6, 18, 12))
    displace(g, (v) => { v.x = Math.sign(v.x) * 3.4 * Math.abs(v.x / 3.6) ** 0.6; v.z = Math.sign(v.z) * 3.4 * Math.abs(v.z / 3.6) ** 0.6; v.y *= 0.42 })
    return done([at(paint(g, (X, y, z, nx, ny, nz, out) => out.set((Math.floor(X + 30) + Math.floor(z + 30)) % 2 ? (x > 0 ? '#ffb52e' : '#ff7ac6') : '#fff3d8')), 0, 1.5, 0)], 3)
  },
  lamp: () => done([C(2.4, 2.6, 0.8, '#8a5a34', 0, 0.4), C(0.35, 0.45, 20, '#c98d4e', 0, 10, 0, null, 9), at(paint(smooth(cyl(3, 5.4, 6.4, 22, 1, true)), (x, y, z, nx, ny, nz, out) => out.set('#ffe7a8').multiplyScalar(1.45)), 0, 22, 0), C(2.9, 2.9, 0.2, '#fff3c8', 0, 25.1)], 10),
  tv: () => done([B(4, 20, 30, '#26222e', 0, 14, 0, null, 0.8), B(0.5, 17, 27, (x, y, z, nx, ny, nz, out) => out.set(y > 0 ? '#7fd8ff' : '#7be04a').multiplyScalar(1.15), 2.1, 14, 0), S(2.2, (x, y, z, nx, ny, nz, out) => out.set('#fff3a0').multiplyScalar(1.4), 2.3, 18.4, 6, [0.2, 1, 1]), B(6, 4, 18, '#8a5a34', 0, 2, 0)], 14, 0.8),
  books: ({ x = 0 }) => done([['#e2262e', 0, 6.4, 0.1], ['#3d7bff', 1, 5.8, -0.2], ['#ffd23f', 2, 5.4, 0.3], ...(x > 0 ? [] : [['#7be04a', 3, 5, -0.1]])].flatMap(([c, i, w, r]) => [B(w, 1.3, 4.6, c, 0, 0.75 + i * 1.4, 0, [0, r, 0], 0.15), B(w - 0.5, 0.95, 4.65, '#fffaf0', 0.35, 0.75 + i * 1.4, 0, [0, r, 0], 0.05)]), 5),
  castle() {
    const list = []
    const col = ['#e8303a', '#ffd23f', '#3d9bff', '#4fc04a']
    ring(4, (a, i) => {
      const x = Math.cos(a + 0.78) * 5.4
      const z = Math.sin(a + 0.78) * 5.4
      for (let k = 0; k < 4; k++) list.push(B(3.6, 3.4, 3.6, col[(i + k) % 4], x, 1.8 + k * 3.5, z, [0, k * 0.08, 0], 0.3))
      list.push(at(paint(lathe([[0, 4], [2.9, 0], [0, 0]], 4), col[(i + 2) % 4]), x, 14.2, z, [0, 0.78, 0]))
    })
    for (let i = 0; i < 4; i++) list.push(B(7.4, 6.6, 2.4, col[i], Math.sin((i * Math.PI) / 2) * 5.2, 3.4, Math.cos((i * Math.PI) / 2) * 5.2, [0, (i * Math.PI) / 2, 0], 0.3))
    list.push(B(3.2, 4.4, 2.8, '#2a2230', 0, 2.2, 5.3), C(0.18, 0.18, 6, '#c9d4e4', 0, 17.8, 0, null, 6), B(3.4, 2, 0.2, '#ff5a8c', 1.8, 19.6, 0), B(5, 11, 5, '#ffb52e', 0, 9.4, 0, null, 0.4))
    return done(list, 9)
  },
  blocks: ({ x = 0 }) => done([B(3.4, 3.4, 3.4, '#ffd23f', -0.8, 1.7, 0, [0, 0.3, 0], 0.35), B(3, 3, 3, '#3d9bff', 1.9, 1.5, 1.4, [0, x, 0], 0.35), B(3, 3, 3, '#ff5a6e', 0.2, 4.9, 0.4, [0, 0.8, 0], 0.35), B(1.4, 1.8, 3.6, '#ffffff', -0.8, 1.7, 0, [0, 0.3, 0], 0.1)], 5),
  rocket: () => done([L([[0, 15], [1.2, 12.6], [2.3, 9], [2.4, 4], [1.7, 1.6], [0, 1.6]], (x, y, z, nx, ny, nz, out) => out.set(y > 11 ? '#e8303a' : y > 5 && y < 5.8 ? '#3d9bff' : '#f4f6ff')), ...ring(3, (a) => at(B(0.5, 4.6, 3, '#e8303a'), Math.sin(a) * 2.7, 2.2, Math.cos(a) * 2.7, [0.3, a, 0])), S(1, '#7fe3ff', 0, 8.6, 1.9, [1, 1, 0.5]), C(1.3, 1.7, 1.4, '#7f8a9c', 0, 1)], 8),
  ball: () => done([S(3, (x, y, z, nx, ny, nz, out) => out.set(['#e8303a', '#fffaf0', '#3d9bff', '#fffaf0', '#ffd23f', '#fffaf0'][Math.floor(((Math.atan2(z, x) / TAU + 1) % 1) * 6)]), 0, 3, 0, null, 24, 14), S(0.5, '#ffffff', 0, 5.9, 0)], 5),
  dice() {
    const list = [B(4, 4, 4, '#fffaf0', 0, 0, 0, null, 0.6)]
    for (const [x, y] of [[-1, -1], [1, 1], [0, 0], [1, -1], [-1, 1]]) list.push(S(0.42, '#e8303a', x, 2, y, [1, 0.25, 1]))
    for (const [x, y] of [[-1, 1], [1, -1]]) list.push(S(0.42, '#17131c', x, y, 2, [1, 1, 0.25]), S(0.42, '#17131c', 2, y, x, [0.25, 1, 1]))
    return done([at(merge(list), 0, 2.1, 0, [0, 0.4, 0.05])], 4)
  },
  washer: () => done([B(16, 24, 5, '#f4f6ff', 0, 12, 0, null, 0.8), B(14.6, 3.4, 0.6, '#c9d4e4', 0, 21, 2.6), C(5.2, 5.2, 0.8, '#a8b4c8', 0, 10.6, 2.6, [Math.PI / 2, 0, 0], 28), C(4.3, 4.3, 0.9, '#6fc8ff', 0, 10.6, 2.75, [Math.PI / 2, 0, 0], 28), S(2.4, '#c8ecff', -1.4, 9.4, 2.9, [1, 1, 0.25]), S(1.3, '#ffffff', 1.4, 11.8, 3, [1, 1, 0.3]), ...[-5, -2.6].map((x) => C(0.8, 0.8, 0.6, '#ff5a6e', x, 21, 3, [Math.PI / 2, 0, 0]))], 14, 0.8),
  pipe: () => done([C(1.3, 1.3, 26, '#c98a4e', 0, 13, 0, null, 14), ...[1, 7, 14].map((y) => C(1.75, 1.75, 1.1, '#a8693a', 0, y, 0, null, 14)), C(1, 1, 0.5, '#e2262e', 0, 4, 1.7, [Math.PI / 2, 0, 0]), C(0.25, 0.25, 1.4, '#a8b4c8', 0, 4, 1.3, [Math.PI / 2, 0, 0], 6)], 10),
  sockpile: ({ x = 0 }) => {
    const col = x > 0 ? ['#ff5a6e', '#fff3d8', '#3d9bff'] : ['#7be04a', '#ffd23f', '#b06bff']
    return done([0, 1, 2, 3, 4].map((i) => {
      const g = paint(tube([{ x: -2, y: 0, z: 0 }, { x: 0, y: 0.5, z: 0.4 }, { x: 1.6, y: 0.1, z: 1.4 }, { x: 1.7, y: 0, z: 2.8 }], () => 1, 9), (X, y, z, nx, ny, nz, out) => out.set(Math.sin((X + z) * 4) > 0.3 ? '#ffffff' : col[i % 3]))
      return at(g, Math.cos(i * 1.3) * 1.2, 0.9 + (i > 2 ? 1.6 : 0) + (i > 3 ? 1.2 : 0), Math.sin(i * 1.3) * 1.2 - 1, [0, i * 1.4, 0])
    }), 4)
  },
  soapbox: ({ x = 0 }) => done([B(5, 7.6, 2.8, x > 0 ? '#ff8a3d' : '#3dbfd8', 0, 3.8, 0, null, 0.2), S(1.9, '#ffffff', 0, 4.4, 1.4, [1, 0.8, 0.12]), B(3.6, 0.9, 0.2, '#ffd23f', 0, 6.6, 1.42), S(1.2, '#eafcff', 2.6, 1, 2), S(0.7, '#eafcff', 3.6, 0.6, 1)], 6),
  laundrybasket() {
    const g = smooth(cyl(4.6, 3.8, 5.4, 26, 5, true))
    paint(g, (x, y, z, nx, ny, nz, out) => out.set(Math.sin(Math.atan2(z, x) * 13) > 0.2 && Math.abs(y) < 1.8 ? '#a8c8d8' : '#eaf6ff'))
    return done([at(g, 0, 2.7, 0), C(3.8, 3.8, 0.2, '#a8c8d8', 0, 0.1), at(PROPS.sockpile({ x: 1 }), 0, 3.4, 0, null, 1.1), at(PROPS.sockpile({ x: -1 }), 0.8, 4.4, -0.4, [0, 2, 0], 0.9)], 5)
  },
  chestbox: () => done([B(8.4, 4.4, 5.4, '#7d4a2e', 0, 2.2), at(paint(smooth(cyl(2.7, 2.7, 8.4, 16, 1)), '#8f5a38'), 0, 4.4, 0, [0, 0, Math.PI / 2]), ...[-3, 3].flatMap((x) => [B(0.8, 4.6, 5.7, '#c9a24e', x, 2.2), at(paint(smooth(cyl(2.85, 2.85, 0.8, 16, 1)), '#c9a24e'), x, 4.4, 0, [0, 0, Math.PI / 2])]), B(1.5, 1.8, 0.5, '#ffd23f', 0, 4.2, 2.9)], 6),
  musicbox() {
    const list = [C(6.2, 6.4, 3.4, '#a33d5f', 0, 1.7, 0, null, 30), C(6.6, 6.6, 0.5, '#ffcf5a', 0, 3.5, 0, null, 30), C(6.6, 6.6, 0.5, '#ffcf5a', 0, 0.3, 0, null, 30), C(4.6, 4.6, 0.3, '#ffe0ec', 0, 3.8, 0, null, 26)]
    list.push(L([[0, 3.4], [2.6, 0.2], [2.5, 0], [0.4, 1.6], [0, 1.6]], '#ff9ad5', 0, 4.4, 0, null, 18), S(0.75, '#ffe3cf', 0, 8.6), S(0.8, '#5a331e', 0, 8.9, -0.15, [1, 1, 0.9]), C(0.35, 0.5, 1.4, '#ff9ad5', 0, 7.5))
    for (const s of [-1, 1]) list.push(T([[0, 7.8, 0], [s * 1.4, 9, 0.2], [s * 0.8, 10.6, 0]], () => 0.16, '#ffe3cf', 6))
    list.push(...ring(10, (a) => S(0.35, '#fff3c0', Math.cos(a) * 5.4, 4, Math.sin(a) * 5.4)), C(0.3, 0.3, 2.4, '#c9a24e', 7, 1.8, 0, [0, 0, Math.PI / 2], 8), S(0.7, '#e2262e', 8.3, 1.8, 0))
    return done(list, 6)
  },
  moonwindow() {
    const glass = (x, y, z, nx, ny, nz, out) => out.set('#9fc0ff').lerp(new Color('#e8f2ff'), Math.max(0, 1 - Math.hypot(x - 2, y - 3) * 0.12)).multiplyScalar(1.5)
    const list = [C(12.6, 12.6, 1.4, '#5a4b6f', 0, 21, 0, [Math.PI / 2, 0, 0], 36), C(11, 11, 1.6, glass, 0, 21, 0.1, [Math.PI / 2, 0, 0], 36), B(1, 22, 1, '#5a4b6f', 0, 21, 1), B(22, 1, 1, '#5a4b6f', 0, 21, 1)]
    list.push(S(3.4, (x, y, z, nx, ny, nz, out) => out.set('#fffbe0').multiplyScalar(1.9), 3.4, 24.6, 0.8, [1, 1, 0.1]))
    return merge(list)
  },
  web() {
    const list = []
    const p = (a, d) => [Math.cos(a) * d, 5.6 + Math.sin(a) * d, 0]
    for (let i = 0; i < 8; i++) list.push(T([p((i / 8) * TAU, 0), p((i / 8) * TAU, 5.4)], () => 0.06, '#eef2ff', 4))
    for (const d of [1.5, 3, 4.5]) list.push(T(Array.from({ length: 17 }, (_, i) => p((i / 16) * TAU, d * (i % 2 ? 0.9 : 1))), () => 0.05, '#eef2ff', 4))
    return merge(list)
  },
  framepic: ({ x = 0 }) => done([at(merge([B(7, 8.4, 0.8, '#c9a24e'), B(5.6, 7, 0.9, x > 0 ? '#5a8fae' : '#8a5a7f', 0, 0, 0.05), S(1.6, '#f2c79a', 0, 0.6, 0.5, [1, 1.1, 0.15]), S(2.2, '#3a2b4f', 0, -2.4, 0.5, [1, 0.8, 0.1])]), 0, 4.1, 0, [-0.22, 0, 0])], 6),
  candle: () => merge([done([C(1.7, 1.9, 0.5, '#c9a24e', 0, 0.25), C(1, 1.1, 4.6, '#fff6e0', 0, 2.7), S(0.5, '#fff6e0', 0.9, 4, 0.2, [0.6, 1.4, 0.6])], 4), S(0.6, (x, y, z, nx, ny, nz, out) => out.set('#ffb52e').multiplyScalar(2.2), 0, 6, 0, [0.8, 1.7, 0.8])]),
  stove() {
    const list = [B(40, 26, 4, '#dfe6f0', 0, 17, -1, null, 0.6)]
    for (const x of [-6, 8]) list.push(C(4.6, 4.6, 0.3, '#3a3f4a', x, 7.12, 9, null, 26), C(3.7, 3.7, 0.36, '#6a2020', x, 7.14, 9, null, 26))
    for (let i = 0; i < 5; i++) list.push(C(1.3, 1.3, 1, '#e2262e', -14 + i * 7, 13, 1.4, [Math.PI / 2, 0, 0]))
    list.push(B(12, 5, 0.4, '#1f2a3a', 0, 21, 1.2), B(5, 2.4, 0.5, (x, y, z, nx, ny, nz, out) => out.set('#58ffa0').multiplyScalar(1.5), 0, 21, 1.3))
    return done(list, 16, 0.85)
  },
  sink: () => done([B(18, 26, 3, '#cfe0ec', 0, 17, -1, null, 0.6), T([[0, 14, 1], [0, 21, 1], [0, 23, 4], [0, 21, 7], [0, 18.6, 7]], () => 0.95, '#a8b4c8', 10), ...[-5, 5].map((x) => C(1.5, 1.5, 1.6, x < 0 ? '#3d9bff' : '#e2262e', x, 15, 1.4, [Math.PI / 2, 0, 0]))], 16, 0.85),
  knifeblock: () => done([at(paint(block(6, 9, 6, 0.4), wood('#8a5a34', '#b57b48')), 0, 4.4, 0, [-0.25, 0, 0]), ...[-1.8, 0, 1.8].flatMap((x, i) => [B(1, 4, 1.4, '#2a2230', x, 10.6 + i * 0.4, 2 - i * 0.2, [-0.25, 0, 0]), S(0.2, '#c9d4e4', x, 11, 1.3)])], 9),
  panpot: () => done([L([[0, 0], [3.7, 0], [4.1, 0.6], [4.1, 5], [4.4, 5.2], [3.8, 5.2], [3.7, 0.8], [0, 0.8]], '#e8553a', 0, 0, 0, null, 28), C(3.8, 3.8, 0.2, '#ffcf8a', 0, 4, 0, null, 24), ...[-1, 1].map((s) => T([[s * 4, 3.6, -1.2], [s * 5.4, 3.8, -0.8], [s * 5.4, 3.8, 0.8], [s * 4, 3.6, 1.2]], () => 0.4, '#3a3f4a', 7)), S(0.8, '#7be04a', 1, 4.1, 0.6, [1, 0.4, 1]), S(1, '#ff7a3a', -1.2, 4.1, -0.7, [1, 0.4, 1])], 5),
  saltmill: ({ x = 0 }) => done([L([[0, 0], [1.6, 0], [1.7, 0.6], [1.1, 2.6], [1.5, 5.4], [1.2, 6], [0, 6]], wood(x < 0 ? '#e8d8c0' : '#5a331e', x < 0 ? '#ffffff' : '#7d4a24')), S(1.3, x < 0 ? '#e8eefc' : '#3a2010', 0, 6.7), S(0.4, '#ffd23f', 0, 8.1)], 6),
  jar: ({ x = 0 }) => done([L([[0, 0], [2.4, 0], [2.6, 0.5], [2.6, 5], [1.9, 5.8], [0, 5.8]], (X, y, z, nx, ny, nz, out) => out.set(y < 4.2 ? (Math.abs(x) % 4 < 2 ? '#d8303f' : '#ffb52e') : '#eaf6ff').multiplyScalar(1 + noise(X * 1.6, y * 1.6, z * 1.6) * 0.12)), C(2.1, 2.1, 1, '#4fae5a', 0, 6.3, 0, null, 18), B(2.8, 1.8, 0.3, '#fffaf0', 0, 2.4, 2.5)], 5),
  carton: () => done([B(4.6, 7, 4.6, '#fbfbff', 0, 3.5, 0, null, 0.15), B(4.7, 2.6, 4.7, '#3d9bff', 0, 2.2, 0, null, 0.1), at(paint(cyl(0.1, 3.25, 2.4, 4), '#eef2ff'), 0, 8.1, 0, [0, Math.PI / 4, 0], [1, 1, 1]), B(4.4, 1.2, 0.3, '#ffffff', 0, 9.4), S(1.2, '#17131c', 0.8, 5.2, 2.2, [1, 0.7, 0.12])], 6),
  icecube: ({ x = 0 }) => done([at(paint(block(3.6, 3.4, 3.6, 0.5), gradient('#a8dcff', '#f4fcff', -1.7, 1.7, 0.05)), 0, 1.6, 0, [0.06, x, 0.05]), at(paint(block(2, 1.9, 2, 0.3), '#d4f0ff'), 2.1, 0.9, 1.4, [0, 0.6, 0])], 3, 0.85),
  fridgelamp: () => merge([done([C(1.6, 1.9, 0.8, '#a8b4c8', 0, 0.4), C(0.3, 0.3, 5, '#c9d4e4', 0, 3)], 4), S(1.7, (x, y, z, nx, ny, nz, out) => out.set('#ffdc8a').multiplyScalar(1.9), 0, 6.4)]),
  throne() {
    const list = [L([[0, 0], [9, 0], [9.6, 1.2], [8.8, 1.6], [0, 1.6]], '#c9d4e4', 0, 0, 0, null, 34), C(8.4, 8.4, 0.3, '#fff3f7', 0, 1.7, 0, null, 32)]
    list.push(...ring(12, (a) => at(paint(lathe([[0, 4], [0.7, 0], [0, 0]], 5), '#8ee9ff'), Math.cos(a) * 9, 1, Math.sin(a) * 9)))
    return done(list, 2, 0.85)
  },
  shelf: () => done([B(20, 1, 6, '#b57b48', 0, 8), B(1, 8, 5, '#8a5a34', -9, 4), B(1, 8, 5, '#8a5a34', 9, 4)], 8),
}
export const HEIGHT = { boulder: 6.5, gnome: 13, basket: 8, stump: 5, geode: 11, toolbox: 8, castle: 14, musicbox: 4.4, boot: 10, bucket: 6, laundrybasket: 5.4, chestbox: 6.6, throne: 1.8, ball: 5, dice: 4, books: 5, cushion: 2.6, panpot: 5.2, icecube: 3.3, plate: 0.5, stone: 2.4, waterlily: 1.4, soapbox: 7.6 }
export const hasProp = (kind) => Object.hasOwn(PROPS, kind)
export const buildProp = (o) => {
  const g = PROPS[o.kind](o)
  return o.s && o.s !== 1 ? at(g, 0, 0, 0, null, o.s) : g
}

// --- What every zone has: egg nests, workbenches, gates ------------------------------------------------------------
export function buildEggNest() {
  const list = []
  const rand = mulberry32(77)
  const bowl = lathe([[0, 0.5], [2, 0.5], [2.9, 1.2], [3.5, 1], [3.6, 0.3], [3.1, 0], [0, 0]], 24)
  displace(bowl, (v) => { const k = 1 + noise(v.x * 1.4, v.y * 3, v.z * 1.4) * 0.12; v.x *= k; v.z *= k })
  list.push(paint(bowl, (x, y, z, nx, ny, nz, out) => out.set('#b5652c').lerp(new Color('#e09a4e'), 0.5 + 0.5 * noise(x * 2, y * 5, z * 2))))
  for (let i = 0; i < 18; i++) {
    const a = rand() * TAU
    list.push(C(0.09, 0.12, 2.2 + rand(), i % 2 ? '#c97a3a' : '#8a4a20', Math.cos(a) * 3, 0.6 + rand() * 0.7, Math.sin(a) * 3, [Math.PI / 2 + (rand() - 0.5) * 0.5, -a + (rand() - 0.5) * 0.9, 0], 5))
  }
  return done(list, 1.2)
}
// style = [shell, spots, accent]
export function buildBigEgg([a, b, c], seed = 1) {
  const g = smooth(sphere(1, 26, 20))
  displace(g, (v) => { const t = (v.y + 1) / 2; const k = 1.02 - t * 0.24; v.set(v.x * k * 1.65, v.y * 2.2, v.z * k * 1.65) })
  const rand = mulberry32(seed * 91 + 7)
  const spots = Array.from({ length: 11 }, (_, i) => {
    const u = i * 2.4
    const y = -1.5 + (i / 10) * 3.2
    const r = Math.sqrt(Math.max(0, 1 - (y / 2.2) ** 2)) * 1.6
    return [Math.cos(u) * r, y, Math.sin(u) * r, 0.42 + rand() * 0.26]
  })
  paint(g, (x, y, z, nx, ny, nz, out) => {
    out.set(a)
    for (const [sx, sy, sz, r] of spots) {
      const d = Math.hypot(x - sx, y - sy, z - sz)
      if (d < r * 0.42) return out.set(c)
      if (d < r * (0.85 + 0.25 * Math.sin(Math.atan2(y - sy, x - sx + z - sz) * 5))) out.set(b)
    }
    out.multiplyScalar(0.86 + 0.14 * Math.max(0, ny + 0.4))
  })
  return at(g, 0, 2.5, 0)
}
export function buildBench() {
  const list = [B(9, 0.9, 4.4, wood('#a8693a', '#d29a5a'), 0, 3.3, 0, null, 0.2)]
  for (const x of [-3.7, 3.7]) for (const z of [-1.5, 1.5]) list.push(B(0.8, 3, 0.8, '#8a5a34', x, 1.5, z))
  list.push(B(7.6, 0.5, 3, '#8a5a34', 0, 1, 0), B(9, 4.4, 0.5, '#8a5a34', 0, 6, -2), B(8.2, 0.4, 1.4, '#c98d4e', 0, 6.6, -1.4))
  for (const [x, c] of [[-2.8, '#ff4fa8'], [-1.2, '#58ffd2'], [0.4, '#ffd23f'], [2, '#ff5a2e']]) list.push(L([[0, 0], [0.55, 0], [0.6, 0.7], [0.2, 1.1], [0.2, 1.5], [0, 1.5]], c, x, 6.8, -1.4, null, 10), C(0.24, 0.2, 0.3, '#c98d4e', x, 8.4, -1.4, null, 8))
  list.push(C(1.1, 0.9, 1.4, '#7f8a9c', -2.4, 4.4, 0.4), C(0.95, 0.95, 0.1, '#7be04a', -2.4, 5.1, 0.4), B(0.5, 0.5, 3.4, '#a8693a', 1.8, 4, 0.5, [0, 0.7, 0]), B(1.8, 0.9, 0.9, '#8f9ab0', 2.9, 4.2, 1.6, [0, 0.7, 0]))
  return done(list, 5)
}
// A gate: { frame } always stands there, { shut } goes when it opens.
// seeThrough = it stands in a fence or hedge, so there is no dark hole behind it.
export function buildGate(kind, seeThrough = false) {
  const mound = () => {
    const list = []
    const rand = mulberry32(12)
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
      const h = 6.6 - row * 1.55
      const g = B(2.7, h, 2.4, (x, y, z, nx, ny, nz, out) => out.set(ny > 0.6 ? '#9a5a34' : '#6b3a22').multiplyScalar(1 + noise(x * 1.4, y * 1.4, z * 1.4) * 0.22), (i - 1.5) * 2.5 + (rand() - 0.5) * 0.5, h / 2 - 0.2, row * 1.7 - 1, [0, (rand() - 0.5) * 0.2, 0], 0.4)
      list.push(g)
    }
    for (const [x, y, z] of [[-2, 4.6, 1.4], [2.2, 2.6, 3.4], [-3, 1.2, 4.8]]) list.push(B(1.1, 0.9, 0.9, '#9aa0b8', x, y, z, [0.3, 0.4, 0]))
    list.push(at(paint(blade(1.9, 0.18, 0.3, 0.1, 3), '#2f9b2c'), -1, 6.3, -0.6), at(paint(blade(1.3, 0.3, 0.9, 0.1, 3), '#3fb83a'), -1, 7.7, -0.6, [0.9, 1, 0]), at(paint(blade(1.3, 0.3, 0.9, 0.1, 3), '#3fb83a'), -1, 7.7, -0.6, [0.9, -1.9, 0]))
    return done(list, 6, 0.8)
  }
  const arch = (c, h = 13, w = 6.4) => [...[-1, 1].map((s) => B(2.4, h, 2.6, c, s * w, h / 2, 0, null, 0.4)), B(w * 2 + 4, 2.6, 3.2, c, 0, h + 1, 0, null, 0.5), B(w * 2 - 1.6, h, 0.6, '#120a08', 0, h / 2, -1.2)]
  const lock = (y = 5.4) => [B(2.6, 2.4, 1, '#ffc93c', 0, y, 1.5, null, 0.3), T([[-0.8, y + 1, 1.5], [-0.8, y + 2.6, 1.5], [0.8, y + 2.6, 1.5], [0.8, y + 1, 1.5]], () => 0.24, '#c9d4e4', 7), C(0.36, 0.36, 0.3, '#3a2010', 0, y + 0.1, 2.05, [Math.PI / 2, 0, 0])]
  const door = (c, extra) => done([...[-3.8, -1.3, 1.3, 3.8].map((x, i) => B(2.4, 11.6, 0.9, (X, y, z, nx, ny, nz, out) => out.set(c).multiplyScalar(i % 2 ? 0.92 : 1.06), x, 5.8, 0, null, 0.15)), B(10, 1, 1.3, '#e0702a', 0, 9, 0.2), B(10, 1, 1.3, '#e0702a', 0, 2.6, 0.2), ...extra], 9)
  const cog = (y) => [...ring(8, (a) => B(1, 1.3, 0.8, '#ffb52e', Math.cos(a) * 2.4, y + Math.sin(a) * 2.4, 1, [0, 0, a + Math.PI / 2])), C(2.3, 2.3, 0.8, '#e89a1f', 0, y, 1, [Math.PI / 2, 0, 0], 18), C(0.9, 0.9, 1, '#5a331e', 0, y, 1.1, [Math.PI / 2, 0, 0])]
  if (kind === 'dig') return { frame: done([...(seeThrough ? [] : [B(9.6, 8, 0.5, '#120a08', 0, 3.6, -2.4)]), ...[-1, 1].map((s) => at(paint(stone(1.6, mulberry32(3 + s), 1), '#8f94a4'), s * 6.4, 0.7, 0.6))], 6), shut: mound() }
  if (kind === 'push') return { frame: done(arch('#8f8da4', 10, 6), 8), shut: at(PROPS.boulder(), 0, 0, 1.6, null, [1.2, 1.35, 1]) }
  if (kind === 'gnaw') return { frame: done(arch('#7a5236', 11, 6.2), 8), shut: done([0, 1, 2, 3, 4].map((i) => paint(tube([{ x: -7, y: 1 + i * 2.2, z: 0 }, { x: -2, y: 2.4 + ((i * 3) % 5) * 1.7, z: 1 }, { x: 2, y: 1.4 + ((i * 2) % 5) * 1.9, z: 0.4 }, { x: 7, y: 1.6 + ((i * 4) % 5) * 1.9, z: 0 }], () => 0.85, 8), wood('#8a5228', '#c98d4e'))), 8) }
  if (kind === 'climb') return { frame: done([...arch('#8a5a34', 14, 5.6), ...[-1, 1].map((s) => T([[s * 1.7, 0, 1.8], [s * 1.7, 13.4, 1.2]], () => 0.24, '#e2b077', 6)), ...Array.from({ length: 7 }, (_, i) => C(0.2, 0.2, 3.4, '#c98d4e', 0, 1.4 + i * 1.8, 1.7 - i * 0.08, [0, 0, Math.PI / 2], 6))], 9), shut: done([L([[0, 3.6], [1.7, 3.2], [2.1, 1.6], [1.6, 0], [0, 0]], '#d8b27a', 0, 9, 2.4), T(ring(14, (a) => [Math.cos(a) * 1.7, 0.4 + a * 0.06, 2.8 + Math.sin(a) * 1.7]), () => 0.3, '#e2b077', 6)], 6) }
  if (kind === 'gear') return { frame: done(arch('#7f7d92', 13), 9), shut: door('#8a6a4a', cog(6)) }
  if (kind === 'bell') return { frame: at(paint(block(0.1, 0.1, 0.1), '#e2262e'), 0, -3, 0), shut: at(merge([...ring(3, (a) => C(0.7, 0.7, 0.4, '#ffd23f', Math.cos(a) * 2.6, 5 + Math.sin(a) * 2.6, 0.2, [Math.PI / 2, 0, 0]))]), 0, 0, -1.4) }
  return { frame: done(arch('#74728a', 13), 9), shut: door('#a86f3f', lock()) }
}
