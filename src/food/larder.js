// The foods of the later zones as painted geometry, like models.js: on y = 0, footprint radius about 1.
import { Color, Shape, TorusGeometry } from 'three'
import { at, blade, block, cyl, displace, extrude, fbm3, gradient, ico, lathe, merge, mulberry32, noise, paint, seg, smooth, sphere, tube } from '../world/geo.js'

const TAU = Math.PI * 2
const S = (r, c, x = 0, y = 0, z = 0, k = null, r3 = null, w = 14, h = 10) => at(paint(smooth(sphere(r, w, h)), c), x, y, z, r3, k ?? 1)
const C = (a, b, h, c, x = 0, y = 0, z = 0, r = null, s = 14) => at(paint(cyl(a, b, h, s), c), x, y, z, r)
const B = (w, h, d, c, x = 0, y = 0, z = 0, r = null, b) => at(paint(block(w, h, d, b), c), x, y, z, r)
const L = (pts, c, x = 0, y = 0, z = 0, r = null, s = 20) => at(paint(lathe(pts, s), c), x, y, z, r)
const T = (pts, r, c, s = 6) => paint(tube(pts.map(([x, y, z]) => ({ x, y, z })), r, s), c)
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i))
const mix = (a, b, k = 0.5) => (x, y, z, nx, ny, nz, out) => out.set(a).lerp(new Color(b), Math.min(1, Math.max(0, ny * 0.5 + k)))
const bumpy = (g, k, f = 3) => displace(g, (v) => v.multiplyScalar(1 + noise(v.x * f + 4, v.y * f, v.z * f) * k))
const stalk = (c = '#7d4824', y = 1.6, x = 0) => T([[x, y - 0.25, 0], [x + 0.05, y, 0.03], [x + 0.18, y + 0.28, 0.05]], () => 0.07, c)
const leaves = (n, y, c1 = '#1f8a34', c2 = '#6fd84a', len = 0.6) => ring(n, (a) => {
  const l = blade(len, (t) => 0.17 * Math.sin(Math.min(1, 0.15 + t * 0.9) * Math.PI) + 0.01, 0.2, 0.03, 4)
  paint(l, gradient(c1, c2, 0, len))
  return at(at(l, 0, 0, 0, [1.25, 0, 0]), 0, y, 0, [0, a, 0])
})
const fruit = (a, b, k = [1, 1, 1], extra = []) => merge([S(1, mix(a, b, 0.45), 0, 0.96 * k[1], 0, k, null, 20, 14), ...extra])

function blueberry() {
  const g = smooth(sphere(1, 20, 14))
  displace(g, (v) => { if (v.y > 0.8) v.y = 0.8 - (v.y - 0.8) * 0.8 })
  return merge([at(paint(g, mix('#2438d8', '#5f7bff', 0.4)), 0, 0.98, 0), ...ring(5, (a) => at(at(paint(blade(0.42, 0.16, 0.12, 0.04, 2), '#1a2468'), 0, 0, 0.1, [0.9, 0, 0]), 0, 1.76, 0, [0, a, 0]))])
}
function peanut() {
  const g = smooth(sphere(1, 22, 14))
  displace(g, (v) => { const w = 0.5 + 0.13 * Math.cos(v.x * 6.2); v.set(v.x * 1.25, v.y * w, v.z * w); v.y += Math.sin(v.x * 1.4) * 0.05 })
  paint(g, (x, y, z, nx, ny, nz, out) => out.set('#f0b45f').lerp(new Color('#ffdca0'), Math.max(0, ny) * 0.6 + (Math.sin(x * 17) * Math.sin(Math.atan2(z, y) * 7) > 0.4 ? -0.3 : 0.1)))
  return at(g, 0, 0.58, 0, [0, 0.5, 0.06])
}
function pumpkin(c1 = '#ff8a1f', c2 = '#e2600f') {
  const g = smooth(sphere(1, 30, 14))
  displace(g, (v) => { const k = 1 + Math.abs(Math.sin(Math.atan2(v.z, v.x) * 5)) * 0.15 - 0.08; v.x *= k; v.z *= k; v.y *= 0.8 })
  paint(g, (x, y, z, nx, ny, nz, out) => out.set(c1).lerp(new Color(c2), 1 - Math.abs(Math.sin(Math.atan2(z, x) * 5))))
  return merge([at(g, 0, 0.78, 0), T([[0, 1.4, 0], [0.05, 1.75, 0], [0.25, 1.95, 0.1]], (t) => 0.15 - t * 0.05, '#4f8f3a', 7), ...leaves(2, 1.5, '#2f8f2c', '#8be05a', 0.9)])
}
function cookieDisc(r = 1, h = 0.34, c = '#d9923f', chip = '#4a2614') {
  const g = smooth(lathe([[0, 0], [r * 0.85, 0], [r, h * 0.4], [r * 0.96, h * 0.75], [r * 0.6, h], [0, h * 1.05]], 22))
  bumpy(g, 0.03, 4)
  paint(g, mix(c, '#f4bd6c', 0.3))
  return merge([g, ...Array.from({ length: 9 }, (_, i) => B(0.19, 0.13, 0.19, chip, Math.cos(i * 2.4) * Math.sqrt(i / 9) * r * 0.78, h * 0.98, Math.sin(i * 2.4) * Math.sqrt(i / 9) * r * 0.78, [0.2, i, 0.1], 0.03))])
}
function wedge(depth, layers, topping = []) {
  // A cake or pizza slice: layers = [[height, colour], ...]
  const s = new Shape()
  s.moveTo(-1.1, 0)
  s.lineTo(0.85, 0.62)
  s.quadraticCurveTo(1.05, 0, 0.85, -0.62)
  s.closePath()
  const list = []
  let y = 0
  for (const [h, c, grow = 0] of layers) {
    const g = extrude(s, h, 0.03, 1, 8)
    at(g, 0, 0, 0, [-Math.PI / 2, 0, 0], [1 + grow, 1, 1 + grow])
    list.push(at(paint(g, c), 0, y + 0.03, 0))
    y += h
  }
  return merge([...list, ...topping])
}
function grapes() {
  const list = []
  let i = 0
  for (const [n, r, y] of [[6, 0.62, 0.42], [6, 0.55, 0.95], [3, 0.28, 1.4]]) for (const [x, z] of ring(n, (a) => [Math.cos(a + y) * r, Math.sin(a + y) * r])) list.push(S(0.4, mix(i++ % 2 ? '#7a2fc0' : '#8f45d8', '#d49aff', 0.25), x, y, z, null, null, 10, 8))
  return merge([...list, stalk('#5f8f3a', 1.95), ...leaves(2, 1.75)])
}
const sandwich = () => {
  const s = new Shape()
  s.moveTo(-0.95, -0.6)
  s.lineTo(0.95, -0.6)
  s.lineTo(0, 0.95)
  s.closePath()
  const slab = (h, c, y, k = 1) => at(paint(at(extrude(s, h, 0.05, 1), 0, 0, 0, [-Math.PI / 2, 0, 0]), c), 0, y, 0, null, [k, 1, k])
  const crust = (x, y, z, nx, ny, nz, out) => out.set(Math.abs(ny) > 0.6 ? '#ffe8bd' : '#c98a3f')
  return merge([slab(0.26, crust, 0.05), slab(0.08, '#6fd84a', 0.36, 1.06), slab(0.1, '#ff5a4a', 0.46), slab(0.08, '#ffd23f', 0.58, 1.05), slab(0.26, crust, 0.7), C(0.03, 0.03, 0.8, '#c98d4e', 0, 1.25, 0.1), S(0.14, '#e8303a', 0, 1.6, 0.1)])
}
function ringCake(base, icing, colors) {
  const g = smooth(new TorusGeometry(0.64, 0.36, seg(8), seg(22, 9)))
  at(g, 0, 0, 0, [Math.PI / 2, 0, 0])
  paint(g, mix(base, '#f3c27a', 0.2))
  const ice = smooth(new TorusGeometry(0.64, 0.385, seg(9), seg(24, 9)))
  at(ice, 0, 0, 0, [Math.PI / 2, 0, 0])
  displace(ice, (v) => { const e = 0.02 + Math.sin(Math.atan2(v.z, v.x) * 6) * 0.07; if (v.y < e) v.y = Math.max(v.y, e - 0.05) * 0.9 })
  return merge([at(g, 0, 0.36, 0), at(paint(ice, icing), 0, 0.37, 0), ...ring(seg(18, 6), (a, i) => at(paint(cyl(0.035, 0.035, 0.17, 5), colors[i % colors.length]), Math.cos(a) * (0.64 + Math.sin(i * 2.1) * 0.22), 0.74, Math.sin(a) * (0.64 + Math.sin(i * 2.1) * 0.22), [0, i, Math.PI / 2]))])
}
function tiers(list, candles) {
  const out = []
  let y = 0
  for (const [r, h, c, i] of list) {
    out.push(C(r, r, h, c, 0, y + h / 2, 0, null, 26), ...ring(12, (a) => S(r * 0.17, i, Math.cos(a) * r, y + h, Math.sin(a) * r, null, null, 7, 5)))
    y += h
  }
  for (const [x, z] of ring(candles, (a) => [Math.cos(a) * 0.22, Math.sin(a) * 0.22])) out.push(C(0.045, 0.045, 0.34, '#ffffff', x, y + 0.17, z, null, 6), S(0.075, (X, Y, Z, nx, ny, nz, o) => o.set('#ffb52e').multiplyScalar(2), x, y + 0.42, z, [0.8, 1.5, 0.8], null, 6, 5))
  return merge(out)
}
const lump = (a, b, k = 0.24, sy = 0.75, seedN = 0) => {
  const g = smooth(ico(1, 2))
  displace(g, (v) => { v.multiplyScalar(0.9 + fbm3(v.x * 1.4 + seedN, v.y * 1.4, v.z * 1.4, 2) * k * 2); v.y *= sy })
  paint(g, (x, y, z, nx, ny, nz, out) => out.set(a).lerp(new Color(b), Math.max(0, ny * 0.6 + 0.35)).multiplyScalar(noise(x * 5, y * 5, z * 5) > 0.45 ? 0.78 : 1))
  return at(g, 0, sy * 0.86, 0)
}
function snail() {
  const pts = []
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU * 2.3
    const r = 0.12 + (i / 40) * 0.62
    pts.push([Math.cos(a) * r, 0.86 + Math.sin(a) * r, (1 - i / 40) * 0.34])
  }
  return merge([T(pts, (t) => 0.1 + t * 0.32, (x, y, z, nx, ny, nz, out) => out.set('#e09a5a').lerp(new Color('#fff0d0'), Math.sin(Math.atan2(y - 0.86, x) * 9) > 0.3 ? 0.8 : 0.1), 9)])
}
const cob = (a, b) => {
  const list = [C(0.42, 0.34, 2.1, '#ffe08a', 0, 0.5, 0, [Math.PI / 2, 0, 0])]
  for (let r = 0; r < 10; r++) list.push(...ring(9, (u) => S(0.14, r % 2 ? a : b, Math.cos(u + r * 0.35) * 0.4, 0.5 + Math.sin(u + r * 0.35) * 0.4, -0.95 + r * 0.21, null, null, 5, 4)))
  for (const s of [-1, 1]) list.push(at(paint(blade(1.7, 0.34, 0.3, 0.06, 5), gradient('#2f8f2c', '#9bd84a', 0, 1.6)), s * 0.35, 0.3, -1.1, [1.35, s * 0.25, 0]))
  return merge(list)
}
const bean = (c, x, y, z, r) => S(0.34, mix(c, '#ffffff', 0.12), x, y, z, [1.35, 0.85, 0.85], [0, r, 0], 10, 7)
const jarOf = (inside, lid, n = 0) => merge([L([[0, 0], [0.84, 0], [0.95, 0.15], [0.95, 1.5], [0.7, 1.8], [0, 1.8]], (x, y, z, nx, ny, nz, out) => out.set(y < 1.35 ? inside[Math.floor((Math.atan2(z, x) + 4) * 2.4 + y * 3) % inside.length] : '#eaf8ff')), C(0.76, 0.76, 0.3, lid, 0, 1.95, 0, null, 18), ...(n ? [S(0.2, '#ffd23f', 0, 2.18, 0)] : [])])
const sack = (c, mark) => {
  const g = smooth(sphere(1, 18, 14))
  displace(g, (v) => { const t = (v.y + 1) / 2; const k = t > 0.8 ? 0.55 : 1; v.x *= k; v.z *= k * 0.8; v.y *= 1.15; if (t > 0.92) { v.x *= 1.6; v.z *= 1.6 } })
  return merge([at(paint(g, mix(c, '#fff0d0', 0.12)), 0, 1.1, 0), at(paint(smooth(new TorusGeometry(0.42, 0.08, 6, seg(14))), '#a8693a'), 0, 1.86, 0, [Math.PI / 2, 0, 0]), S(0.42, mark, 0, 1, 0.74, [1, 1.1, 0.2])])
}

const M = {
  pizza: () => wedge(0, [[0.2, '#e8a04a'], [0.1, '#ffd84a', 0.01]], [T([[0.86, 0.22, 0.66], [1.02, 0.24, 0.3], [1.06, 0.24, 0], [1.02, 0.24, -0.3], [0.86, 0.22, -0.66]], () => 0.2, '#e8902e', 9), ...[[0.55, 0.26], [0.35, -0.24], [-0.1, 0.05], [-0.5, -0.02], [0.68, -0.32]].map(([x, z]) => C(0.17, 0.17, 0.07, '#e2262e', x, 0.36, z, null, 14)), S(0.1, '#4fae3a', 0.15, 0.36, 0.2, [1.6, 0.3, 0.8]), S(0.1, '#4fae3a', -0.3, 0.36, 0.14, [1.6, 0.3, 0.8], [0, 1, 0])]),
  petal: () => merge([[0, '#ff8fc4'], [2, '#ffb0d6']].map(([a, c], i) => { const g = smooth(sphere(1, 14, 8)); displace(g, (v) => { v.y = v.y * 0.1 + v.x * v.x * 0.35 + v.z * v.z * 0.12; v.x *= 0.62 }); return at(paint(g, mix(c, '#fff0f8', 0.2)), i * 0.2, 0.08 + i * 0.14, 0, [0, a, 0]) })),
  blueberry,
  strawberry: () => { const g = smooth(sphere(1, 18, 14)); displace(g, (v) => { const k = 0.55 + 0.5 * Math.min(1, (v.y + 1.1) * 0.8); v.x *= k; v.z *= k }); const list = [paint(g, mix('#e8122a', '#ff5a5f', 0.4))]; for (let i = 0; i < 26; i++) { const y = -0.75 + (i / 26) * 1.5; const r = Math.sqrt(1 - y * y) * (0.55 + 0.5 * Math.min(1, (y + 1.1) * 0.8)); list.push(S(0.05, '#ffe07a', Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r, null, null, 5, 4)) } return at(merge([...list, ...leaves(7, 0.92, '#1f8a34', '#6fd84a', 0.75)]), 0, 0.88, 0, [0.5, 0, 0.15]) },
  peanut,
  pumpkin: () => pumpkin(),
  cookiebit: () => cookieDisc(),
  grape: grapes,
  sandwich,
  ringdonut: () => ringCake('#c97a34', '#7a3f22', ['#ffffff', '#ffd23f', '#ff7ac6']),
  bdaycake: () => tiers([[0.98, 0.5, '#ffd1e4', '#ffffff'], [0.7, 0.46, '#fff3f8', '#ff7ac6'], [0.42, 0.42, '#ffd1e4', '#ffffff']], 5),
  truffle: () => lump('#4a2f22', '#8a5f45', 0.26, 0.8),
  root: () => merge([T([[-1, 0.3, 0.2], [-0.4, 0.42, -0.1], [0.3, 0.4, 0.15], [1, 0.3, -0.1]], (t) => 0.38 - t * 0.2, mix('#b5713a', '#e8b070', 0.2), 9), T([[-0.2, 0.4, 0], [0, 0.7, 0.5], [0.2, 0.8, 0.9]], (t) => 0.16 - t * 0.1, '#c98a50'), T([[-0.7, 0.4, 0], [-0.9, 0.9, -0.3], [-1.1, 1.3, -0.3]], (t) => 0.13 - t * 0.07, '#5fae3a')]),
  shell: () => { const g = smooth(sphere(1, 20, 12)); displace(g, (v) => { v.y = v.y < 0 ? 0 : v.y * 0.75; v.z *= 1.15 }); return merge([paint(g, (x, y, z, nx, ny, nz, out) => out.set(Math.abs(x) < 0.05 ? '#0f3a4a' : '#1f8f9f').lerp(new Color('#8affc8'), Math.max(0, ny - 0.3) + (Math.sin(z * 7) > 0.75 ? 0.3 : 0))), S(0.34, '#14303a', 0, 0.2, 1.15, [1.3, 0.8, 0.8])]) },
  glowshroom: () => merge([L([[0, 0], [0.36, 0], [0.28, 0.4], [0.26, 0.95], [0, 1]], '#d8fff0'), L([[0, 0.85], [0.8, 0.76], [1, 0.9], [0.9, 1.2], [0.5, 1.5], [0, 1.6]], (x, y, z, nx, ny, nz, out) => out.set('#2fe0b0').multiplyScalar(ny < -0.1 ? 1.7 : 1.2), 0, 0, 0, null, 22), ...ring(6, (a, i) => S(0.12, (x, y, z, nx, ny, nz, out) => out.set('#eafff8').multiplyScalar(1.6), Math.cos(a) * 0.62, 1.32, Math.sin(a) * 0.62, [1, 0.5, 1], null, 7, 5))]),
  potato: () => { const g = lump('#b5803f', '#e8bf7a', 0.16, 0.72, 5); return at(merge([g, ...[[0.5, 1.2, 0.3], [-0.4, 1.25, -0.2], [0.1, 1, 0.75]].map(([x, y, z]) => S(0.08, '#7d5228', x, y, z, [1.4, 0.4, 1], null, 6, 4))]), 0, 0, 0, null, [1.2, 1, 0.85]) },
  waterberry: () => fruit('#1fa8c8', '#a8f4ff', [1, 0.95, 1], [stalk('#3f8f5a', 1.95), S(0.2, '#ffffff', -0.35, 1.45, 0.62, [1, 0.8, 0.4])]),
  snail,
  corn: () => cob('#ffd23f', '#ffe680'),
  lotus: () => merge([L([[0, 0], [0.3, 0], [0.95, 0.95], [0.98, 1.12], [0, 1.14]], '#6fae4a'), ...ring(7, (a) => S(0.17, '#f4e0a0', Math.cos(a) * 0.62, 1.16, Math.sin(a) * 0.62, null, null, 8, 6)), S(0.19, '#f4e0a0', 0, 1.17, 0, null, null, 8, 6)]),
  fish: () => { const g = smooth(sphere(1, 22, 14)); displace(g, (v) => { v.x *= 0.36 * (1 - Math.max(0, -v.z) * 0.45); v.y *= 0.52 * (1 - Math.max(0, -v.z) * 0.35); v.z *= 1.15 }); return at(merge([paint(g, (x, y, z, nx, ny, nz, out) => out.set('#3f8fd8').lerp(new Color('#eaf8ff'), Math.max(0, 0.35 - y * 1.2)).multiplyScalar(Math.sin(z * 16) * Math.sin(y * 16) > 0.4 ? 1.12 : 1)), ...[-1, 1].map((s) => at(paint(blade(0.75, 0.24, 0.1, 0.05, 3), '#ff9a3d'), 0, 0, -1, [-1.57 + s * 0.6, 0, 0])), at(paint(blade(0.6, 0.35, 0.2, 0.05, 3), '#ff9a3d'), 0, 0.4, 0.2, [-0.6, 0, 0]), ...[-1, 1].flatMap((s) => [S(0.13, '#ffffff', s * 0.24, 0.14, 0.75), S(0.07, '#17131c', s * 0.33, 0.15, 0.8)])]), 0, 0.42, 0, [0, 0, 1.35]) },
  cherry: () => merge([S(0.62, mix('#c8102a', '#ff5a5f', 0.3), -0.42, 0.6, 0), S(0.58, mix('#b50d24', '#ff4a55', 0.3), 0.5, 0.56, 0.2), T([[-0.42, 1.15, 0], [-0.2, 1.6, 0], [0.1, 1.95, 0]], () => 0.045, '#4f9a36'), T([[0.5, 1.1, 0.2], [0.35, 1.55, 0.1], [0.1, 1.95, 0]], () => 0.045, '#4f9a36'), at(paint(blade(0.7, 0.2, 0.2, 0.03, 4), '#5fc04a'), 0.1, 1.95, 0, [1.2, 1.2, 0])]),
  honeydrop: () => merge([L([[0, 0], [0.7, 0.08], [0.95, 0.5], [0.72, 1.05], [0.3, 1.5], [0, 1.85]], (x, y, z, nx, ny, nz, out) => out.set('#f09a10').lerp(new Color('#ffe27a'), Math.max(0, 0.4 + ny * 0.5 + nx * 0.2)).multiplyScalar(1.15), 0, 0, 0, null, 24), S(0.16, '#fff8d8', -0.4, 1, 0.58, [1, 1.5, 0.4])]),
  peach: () => { const g = smooth(sphere(1, 24, 14)); displace(g, (v) => { const a = Math.atan2(v.z, v.x); if (Math.abs(a) < 0.35) { const k = 1 - (0.35 - Math.abs(a)) * 0.35; v.x *= k; v.z *= k } }); return merge([at(paint(g, (x, y, z, nx, ny, nz, out) => out.set('#ffb067').lerp(new Color('#ff6a6a'), Math.max(0, nx * 0.6 + 0.2))), 0, 0.96, 0), stalk('#7d4824', 2), ...leaves(2, 1.9)]) },
  nectar: () => merge([L([[0, 0], [0.55, 0], [0.4, 0.3], [0.9, 1.1], [1, 1.5], [0.86, 1.5], [0.7, 1.2], [0, 1.2]], '#ff9ad5', 0, 0, 0, null, 22), C(0.78, 0.78, 0.1, (x, y, z, nx, ny, nz, out) => out.set('#ffc93c').multiplyScalar(1.4), 0, 1.3, 0, null, 20), ...ring(5, (a) => at(at(paint(blade(0.9, 0.3, 0.3, 0.04, 4), '#ff6fb8'), 0, 0, 0.82, [0.9, 0, 0]), 0, 1.25, 0, [0, a, 0]))]),
  honeycomb: () => { const list = []; for (let r = -2; r <= 2; r++) for (let q = -2; q <= 2; q++) { if (Math.abs(q + r) > 2) continue; const x = (q + r / 2) * 0.42; const z = r * 0.365; list.push(at(paint(cyl(0.23, 0.23, 0.6, 6, 1, true), '#e8a01f'), x, 0.32, z), C(0.19, 0.19, 0.48, (X, y, Z, nx, ny, nz, out) => out.set((q * 3 + r) % 4 ? '#ffc93c' : '#fff0a0').multiplyScalar(1.15), x, 0.3, z, null, 6)) } return at(merge(list), 0, 0.95, 0, [1.15, 0, 0]) },
  birdseed: () => merge(Array.from({ length: 12 }, (_, i) => S(0.32, ['#e8c07a', '#c98d4e', '#fff0c8', '#5a4a3a'][i % 4], Math.cos(i * 2.4) * Math.sqrt(i / 12) * 0.85, 0.24 + (i < 4 ? 0.36 : 0), Math.sin(i * 2.4) * Math.sqrt(i / 12) * 0.85, [0.7, 0.7, 1.25], [0, i, 0], 8, 6))),
  driedcorn: () => cob('#e08a2a', '#c8641b'),
  apple: () => { const g = smooth(sphere(1, 24, 16)); displace(g, (v) => { const d = Math.hypot(v.x, v.z); v.y *= 0.92; if (v.y > 0) v.y -= Math.max(0, 0.45 - d) * 0.7; const k = 0.92 + v.y * 0.09; v.x *= k; v.z *= k }); return merge([at(paint(g, mix('#d3122b', '#ff5a4a', 0.35)), 0, 0.92, 0), stalk('#7d4824', 1.85), ...leaves(1, 1.7, '#1f8a34', '#6fd84a', 0.8)]) },
  seedbag: () => sack('#d8b27a', '#ffb52e'),
  seedsack: () => sack('#c99a5f', '#ff8a1f'),
  piecrumb: () => merge([lump('#d98a3a', '#ffd08a', 0.2, 0.6, 9), S(0.4, '#a3154a', 0.25, 0.95, 0.2, [1, 0.5, 1]), B(0.9, 0.12, 0.2, '#e8a85a', -0.1, 1.08, 0, [0, 0.6, 0.1])]),
  egg: () => at(merge([L([[0, -1.1], [0.55, -0.95], [0.88, -0.3], [0.78, 0.45], [0.42, 1.05], [0, 1.2]], (x, y, z, nx, ny, nz, out) => out.set('#fff3e0').lerp(new Color('#e8b890'), noise(x * 7, y * 7, z * 7) > 0.5 ? 0.9 : 0), 0, 0, 0, null, 22)]), 0, 0.84, 0, [1.35, 0.3, 0]),
  pretzel: () => { const p = []; for (let i = 0; i <= 44; i++) { const t = (i / 44) * TAU; p.push([Math.sin(t) * 0.72 + Math.sin(2 * t) * 0.28, 0.3 + Math.cos(3 * t) * 0.1, Math.cos(t) * 0.62 - Math.cos(2 * t) * 0.32]) } return merge([T(p, () => 0.2, mix('#a8571c', '#e09a4a', 0.2), 8), ...Array.from({ length: 12 }, (_, i) => { const q = p[2 + i * 3]; return B(0.09, 0.07, 0.09, '#ffffff', q[0], q[1] + 0.2, q[2], [0.3, i, 0.2]) })]) },
  milkdrop: () => merge([L([[0, 0], [0.75, 0.06], [0.98, 0.45], [0.74, 1], [0.3, 1.5], [0, 1.9]], mix('#e4ecfb', '#ffffff', 0.5), 0, 0, 0, null, 24), S(0.17, '#ffffff', -0.4, 0.95, 0.6, [1, 1.5, 0.4])]),
  milk: () => merge([L([[0, 0], [0.78, 0], [0.85, 0.12], [0.85, 1.5], [0.42, 2.2], [0.42, 2.65], [0, 2.65]], (x, y, z, nx, ny, nz, out) => out.set(y > 2.1 ? '#dfeefa' : '#fbfdff')), C(0.48, 0.48, 0.22, '#e2262e', 0, 2.72, 0, null, 16), S(0.5, '#3d9bff', 0, 0.95, 0.66, [1, 0.9, 0.45])]),
  popcorn: () => merge([[0, 0.55, 0, 0.6], [0.5, 0.5, 0.2, 0.45], [-0.45, 0.5, 0.25, 0.48], [0.1, 0.45, -0.5, 0.45], [0.1, 1.05, 0.05, 0.48], [-0.3, 0.9, -0.3, 0.36]].map(([x, y, z, r], i) => S(r, mix('#ffe9b0', '#ffffff', i === 0 ? 0 : 0.45), x, y, z, null, null, 10, 8))),
  chip: () => { const g = smooth(sphere(1, 22, 8)); displace(g, (v) => { v.y = v.y * 0.07 + (v.x * v.x - v.z * v.z * 0.6) * 0.42 }); return at(paint(g, (x, y, z, nx, ny, nz, out) => out.set('#ffd25a').lerp(new Color('#e89a2e'), Math.max(0, Math.hypot(x, z) - 0.7) * 2 + (noise(x * 5, z * 5) > 0.4 ? 0.3 : 0))), 0, 0.3, 0) },
  candy: () => merge([S(0.7, (x, y, z, nx, ny, nz, out) => out.set(Math.sin(Math.atan2(y, x) * 4 + z * 5) > 0 ? '#ff4b5c' : '#fff3f5'), 0, 0.72, 0), ...[-1, 1].map((s) => at(paint(cyl(0.1, 0.42, 0.55, 9), '#ff8a95'), s * 0.86, 0.72, 0, [0, 0, s * Math.PI / 2]))]),
  chocolate: () => { const list = [B(1.9, 0.26, 1.5, '#5a2f1a', 0, 0.14, 0)]; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) list.push(B(0.42, 0.2, 0.42, mix('#6b3a1f', '#9a5f38', 0.1), -0.69 + i * 0.46, 0.34, -0.48 + j * 0.48, null, 0.06)); return merge([...list, B(1, 0.5, 1.56, '#e2262e', 0.5, 0.2, 0, null, 0.05), B(0.5, 0.52, 1.6, '#ffd23f', 0.1, 0.2, 0, null, 0.05)]) },
  pizzabox: () => merge([B(2, 0.36, 2, '#e8d0a8', 0, 0.2, 0, null, 0.05), at(merge([B(2, 0.12, 2, '#fff3dc', 0, 0, 1), C(0.6, 0.6, 0.14, '#e2262e', 0, 0.02, 1, null, 20), C(0.42, 0.42, 0.16, '#ffd84a', 0, 0.03, 1, null, 18)]), 0, 0.42, -1, [-0.7, 0, 0]), C(0.86, 0.86, 0.12, '#ffd84a', 0, 0.42, 0, null, 22), ...ring(6, (a) => C(0.14, 0.14, 0.06, '#e2262e', Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5, null, 10))]),
  gummy: () => { const c = mix('#ff3d5a', '#ff9aa8', 0.35); return merge([S(0.55, c, 0, 0.62, 0, [1, 1.1, 0.8]), S(0.4, c, 0, 1.4, 0.05), S(0.15, c, -0.3, 1.72, 0), S(0.15, c, 0.3, 1.72, 0), S(0.24, c, -0.5, 0.95, 0.25), S(0.24, c, 0.5, 0.95, 0.25), S(0.28, c, -0.34, 0.25, 0.35), S(0.28, c, 0.34, 0.25, 0.35), S(0.05, '#5a0f20', -0.14, 1.48, 0.42), S(0.05, '#5a0f20', 0.14, 1.48, 0.42)]) },
  lollipop: () => at(merge([at(merge([C(0.85, 0.85, 0.34, (x, y, z, nx, ny, nz, out) => out.set(Math.sin(Math.atan2(z, x) * 1 + Math.hypot(x, z) * 9) > 0 ? '#ff5a8c' : '#fff0a0'), 0, 0, 0, null, 30)]), 0, 0, 0), C(0.07, 0.07, 1.6, '#ffffff', 0, 0, 1.5, [Math.PI / 2, 0, 0], 8)]), 0, 0.3, -0.4),
  cupcake: () => merge([L([[0, 0], [0.56, 0], [0.82, 0.75], [0, 0.75]], (x, y, z, nx, ny, nz, out) => out.set(Math.sin(Math.atan2(z, x) * 16) > 0 ? '#3dbfd8' : '#7fe3ff')), ...[[0.84, 0.88], [0.64, 1.14], [0.4, 1.38]].map(([r, y], i) => at(paint(smooth(new TorusGeometry(r * 0.6, r * 0.42, seg(8), seg(20, 8))), i % 2 ? '#ffd1e4' : '#ffb0d2'), 0, y, 0, [Math.PI / 2, 0, 0], [1, 1, 0.8])), S(0.2, '#e2262e', 0, 1.72, 0)]),
  jelly: () => merge([['#ff4b5c', -0.55, 0.3, 0.2, 0.3], ['#7be04a', 0.5, 0.3, 0.35, 1.2], ['#ffd23f', 0, 0.3, -0.5, 2], ['#3d9bff', 0.55, 0.3, -0.45, 0.7], ['#b06bff', -0.5, 0.3, -0.5, 2.6], ['#ff8a3d', 0, 0.8, 0, 0.9], ['#ff7ac6', 0.1, 0.32, 0.75, 0.1]].map((a) => bean(a[0], a[1], a[2], a[3], a[4]))),
  candyjar: () => jarOf(['#ff4b5c', '#ffd23f', '#3d9bff', '#7be04a', '#ff7ac6'], '#b06bff', 1),
  mint: () => merge([C(0.9, 0.9, 0.5, mix('#c8fff0', '#ffffff', 0.4), 0, 0.27, 0, null, 26), ...ring(6, (a) => at(paint(blade(0.7, 0.13, 0.1, 0.03, 3), '#1fae7a'), Math.cos(a) * 0.12, 0.53, Math.sin(a) * 0.12, [1.57, -a + 1.57, 0]))]),
  biscuit: () => merge([B(1.9, 0.3, 1.3, mix('#d99a4a', '#f7cf8a', 0.3), 0, 0.17, 0, null, 0.08), ...Array.from({ length: 10 }, (_, i) => S(0.05, '#8a5a24', -0.7 + (i % 5) * 0.35, 0.33, i < 5 ? -0.25 : 0.25, [1, 0.4, 1], null, 6, 4)), ...ring(16, (a) => S(0.12, '#e8b060', Math.cos(a) * 0.93, 0.16, Math.sin(a) * 0.64, null, null, 6, 4))]),
  toffee: () => merge([B(1.2, 0.9, 1, mix('#c4752a', '#f0ae5a', 0.3), 0, 0.5, 0, null, 0.16), ...[-1, 1].map((s) => at(paint(blade(0.7, 0.45, 0.1, 0.05, 3), '#ffd23f'), s * 0.6, 0.5, 0, [0, 0, -s * 1.57])), B(1.24, 0.3, 1.04, '#ffd23f', 0, 0.5, 0, null, 0.05)]),
  coconut: () => { const g = smooth(sphere(1, 20, 14)); displace(g, (v) => { v.multiplyScalar(1 + noise(v.x * 7, v.y * 3, v.z * 7) * 0.05); if (v.y > 0.35) v.y = 0.35 }); return merge([at(paint(g, (x, y, z, nx, ny, nz, out) => out.set(y > 0.33 ? '#ffffff' : '#7a4a2a').lerp(new Color('#5a331c'), y > 0.33 ? 0 : 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 14))), 0, 0.98, 0, [0.35, 0, 0.1]), S(0.72, '#e8f4ff', 0, 1.24, 0.1, [1, 0.16, 1], [0.35, 0, 0.1])]) },
  wheel: () => merge([C(1, 1, 0.8, (x, y, z, nx, ny, nz, out) => out.set(ny > 0.5 ? '#ffe07a' : '#e2262e'), 0, 0.42, 0, null, 30), ...[[0.4, 0.2, 0.16], [-0.35, 0.4, 0.12], [-0.1, -0.45, 0.18], [0.5, -0.4, 0.1]].map(([x, z, r]) => C(r, r, 0.05, '#e8a824', x, 0.83, z, null, 12)), at(paint(cyl(0.02, 1.02, 0.84, 3, 1), '#fff0b0'), 0.5, 0.44, 0.6, null, [0.4, 1, 0.4])]),
  oldcandy: () => merge([C(0.28, 0.28, 1.5, (x, y, z, nx, ny, nz, out) => out.set(Math.sin(y * 9 + Math.atan2(z, x)) > 0 ? '#c8485a' : '#f4e4d0'), 0, 0.3, 0, [0, 0, Math.PI / 2]), ...[-1, 1].map((s) => at(paint(cyl(0.08, 0.36, 0.4, 8), '#d8b0a0'), s * 0.92, 0.3, 0, [0, 0, s * Math.PI / 2]))]),
  nuttin: () => merge([C(0.92, 0.92, 0.9, (x, y, z, nx, ny, nz, out) => out.set(Math.abs(y) < 0.2 ? '#ffd23f' : '#3f6fae'), 0, 0.46, 0, null, 26), ...Array.from({ length: 9 }, (_, i) => S(0.25, i % 2 ? '#c98a3f' : '#8a5228', Math.cos(i * 2.4) * Math.sqrt(i / 9) * 0.68, 0.98, Math.sin(i * 2.4) * Math.sqrt(i / 9) * 0.68, [1, 0.8, 1.3], [0, i, 0], 8, 6))]),
  fig: () => merge([L([[0, 0], [0.6, 0.05], [0.95, 0.5], [0.8, 1.05], [0.3, 1.55], [0.12, 1.85], [0, 1.85]], (x, y, z, nx, ny, nz, out) => out.set('#5a2a6f').lerp(new Color('#9a5fae'), 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 9)), 0, 0, 0, null, 24)]),
  fruitcake: () => merge([B(1.9, 0.9, 1.1, mix('#8a4a24', '#c98048', 0.2), 0, 0.46, 0, null, 0.14), B(1.8, 0.16, 1, '#fff6ea', 0, 0.96, 0, null, 0.06), ...Array.from({ length: 14 }, (_, i) => S(0.12, ['#e2262e', '#7be04a', '#ffd23f', '#ff8a3d'][i % 4], -0.75 + (i % 7) * 0.25, i < 7 ? 1.06 : 0.5, i < 7 ? (i % 2 ? 0.25 : -0.25) : 0.56, null, null, 7, 5))]),
  gingerbread: () => { const roof = (s) => B(1.15, 0.12, 1.7, '#fff6f0', s * 0.42, 1.4, 0, [0, 0, -s * 0.8], 0.04); const g = new Shape(); g.moveTo(-0.75, 0); g.lineTo(0.75, 0); g.lineTo(0.75, 0.95); g.lineTo(0, 1.75); g.lineTo(-0.75, 0.95); g.closePath(); return merge([at(paint(extrude(g, 1.3, 0.04, 1), '#b5662c'), 0, 0.02, -0.65), roof(-1), roof(1), B(0.42, 0.7, 0.1, '#e2262e', 0, 0.36, 0.72), ...[-1, 1].map((s) => B(0.28, 0.28, 0.1, '#ffe27a', s * 0.48, 0.62, 0.72)), ...Array.from({ length: 10 }, (_, i) => S(0.1, ['#ff4b5c', '#7be04a', '#3d9bff', '#ffd23f'][i % 4], (i % 2 ? 1 : -1) * (0.3 + (i % 5) * 0.16), 1.62 - (i % 5) * 0.17, -0.6 + ((i * 7) % 10) * 0.13, null, null, 6, 5)), B(0.24, 0.6, 0.24, '#8a4a24', 0.45, 1.85, -0.3)]) },
  bacon: () => merge([-0.42, 0.3].map((z, i) => { const g = smooth(block(2, 0.12, 0.5, 0.03)); const p = paint(at(T(Array.from({ length: 15 }, (_, k) => [-1 + k / 7, 0.2 + Math.sin(k * 1.25 + i) * 0.16, 0]), () => 0.16, '#c8303a', 6), 0, 0, 0, null, [1, 1, 2]), (x, y, zz, nx, ny, nz, out) => out.set(Math.abs(zz) < 0.12 ? '#ffd8c0' : '#c8302e')); g.dispose(); return at(p, 0, 0.08, z, [0, i * 0.12, 0]) })),
  tomato: () => { const g = smooth(sphere(1, 26, 14)); displace(g, (v) => { const k = 1 + Math.sin(Math.atan2(v.z, v.x) * 5) * 0.035; v.x *= k; v.z *= k; v.y *= 0.82 }); return merge([at(paint(g, mix('#e01f1a', '#ff6a4a', 0.3)), 0, 0.8, 0), ...leaves(6, 1.55), stalk('#3f9a36', 1.8)]) },
  bread: () => { const g = smooth(sphere(1, 20, 14)); displace(g, (v) => { v.x *= 1.2; v.z *= 0.72; v.y = v.y < 0 ? v.y * 0.4 : v.y * 0.85 }); return merge([at(paint(g, (x, y, z, nx, ny, nz, out) => out.set('#c97a2a').lerp(new Color('#f4bd6a'), Math.sin(x * 9) > 0.55 && ny > 0.2 ? 1 : Math.max(0, ny) * 0.4)), 0, 0.42, 0)]) },
  burger: () => merge([L([[0, 0], [0.9, 0], [0.98, 0.15], [0.94, 0.34], [0, 0.34]], '#e8a04a'), C(0.98, 0.98, 0.24, '#6b3418', 0, 0.46, 0, null, 24), at(paint(block(1.6, 0.07, 1.6, 0.02), '#ffd23f'), 0, 0.62, 0, [0, 0.78, 0]), at(paint(smooth(new TorusGeometry(0.86, 0.12, 6, seg(20, 8))), '#6fd84a'), 0, 0.72, 0, [Math.PI / 2, 0, 0]), C(0.86, 0.86, 0.1, '#e8303a', 0, 0.76, 0, null, 22), L([[0.98, 0], [1, 0.18], [0.86, 0.52], [0.5, 0.78], [0, 0.86]], mix('#e0913a', '#ffc87a', 0.2), 0, 0.82, 0, null, 24), ...Array.from({ length: 14 }, (_, i) => S(0.055, '#fff3d0', Math.cos(i * 2.4) * Math.sqrt(i / 14) * 0.72, 1.68 - (i / 14) * 0.34, Math.sin(i * 2.4) * Math.sqrt(i / 14) * 0.72, [1.4, 0.7, 1], [0, i, 0], 6, 4))]),
  chicken: () => merge([C(1.15, 1, 0.14, '#ffffff', 0, 0.08, 0, null, 28), S(0.78, mix('#b8601c', '#f0a850', 0.25), 0, 0.78, 0, [1, 0.8, 1.15]), ...[-1, 1].flatMap((s) => [S(0.34, mix('#a8541a', '#e89a48', 0.25), s * 0.56, 0.72, 0.62, [0.9, 0.9, 1.3]), C(0.09, 0.09, 0.5, '#fff6ea', s * 0.62, 0.8, 1.12, [1.3, 0, 0], 8), S(0.14, '#fff6ea', s * 0.64, 0.86, 1.36), S(0.24, '#c4702a', s * 0.74, 0.8, -0.2, [0.6, 0.8, 1.4])]), ...ring(8, (a) => S(0.14, a > 3 ? '#7be04a' : '#ff8a3d', Math.cos(a) * 0.98, 0.24, Math.sin(a) * 0.98, null, null, 7, 5))]),
  icecream: () => merge([at(paint(cyl(0.62, 0.05, 1.5, 16), (x, y, z, nx, ny, nz, out) => out.set((Math.floor(y * 6 + Math.atan2(z, x) * 3) + Math.floor(y * 6 - Math.atan2(z, x) * 3)) % 2 ? '#e8a850' : '#c98538')), 0, 0.42, -0.6, [1.25, 0, 0]), S(0.6, mix('#ff9ac8', '#ffd8ea', 0.3), 0, 0.72, 0.42), S(0.48, mix('#8a5a38', '#c99060', 0.3), 0, 0.98, 0.98)]),
  cheeseblock: () => merge([B(1.8, 1.1, 1.2, mix('#ffc21f', '#ffe27a', 0.4), 0, 0.56, 0, null, 0.06), ...[[-0.5, 0.7, 0.18], [0.3, 0.4, 0.22], [0.6, 0.85, 0.13], [-0.1, 0.9, 0.12]].map(([x, y, r]) => S(r, '#d99210', x, y, 0.6, [1, 1, 0.2])), ...[[-0.3, 0.2, 0.2], [0.5, -0.2, 0.15]].map(([x, z, r]) => S(r, '#d99210', x, 1.1, z, [1, 0.2, 1]))]),
  melon2: () => { const g = smooth(sphere(1, 26, 14)); displace(g, (v) => (v.x *= 1.15)); return at(paint(g, (x, y, z, nx, ny, nz, out) => out.set(Math.sin(Math.atan2(z, y) * 9 + noise(x * 3, y * 3) * 1.4) > 0.1 ? '#1f7a34' : '#7fd85a')), 0, 0.95, 0) },
  cakeslice: () => wedge(0, [[0.4, '#8a4a24'], [0.1, '#fff3f7', 0.02], [0.4, '#8a4a24'], [0.16, '#ff9ac8', 0.03]], [S(0.24, '#e2262e', 0.45, 1.3, 0), ...[-0.2, 0.2].map((z) => S(0.13, '#ffffff', 0.7, 1.16, z * 1.8, [1, 0.8, 1]))]),
  feast() {
    const list = [C(1.12, 1, 0.12, '#ffd23f', 0, 0.07, 0, null, 34), C(1.02, 1.02, 0.06, '#ffffff', 0, 0.15, 0, null, 32)]
    list.push(at(M.chicken(), 0, 0.16, 0.05, null, 0.5), at(M.bdaycake(), -0.52, 0.17, -0.4, null, 0.46), at(M.wheel(), 0.6, 0.17, -0.35, null, 0.38), at(grapes(), 0.66, 0.17, 0.42, null, 0.3), at(M.burger(), -0.66, 0.17, 0.42, null, 0.3), at(pumpkin(), 0.05, 0.17, -0.72, null, 0.28))
    // A golden crown above it all.
    list.push(at(merge([C(0.36, 0.32, 0.2, '#ffc21a', 0, 0, 0, null, 18), ...ring(6, (a) => at(paint(lathe([[0, 0.3], [0.1, 0], [0, 0]], 5), '#ffd84a'), Math.cos(a) * 0.32, 0.08, Math.sin(a) * 0.32)), ...ring(6, (a) => S(0.05, '#ff4b5c', Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35, null, null, 6, 5))]), 0, 1.4, 0))
    return merge(list)
  },
}
export const LARDER = M
