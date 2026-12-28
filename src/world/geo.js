// Geometry toolkit for the hand-built scenery: everything is a BufferGeometry with position, normal,
// color (and `sway`), so whole scenes merge into a few draw calls with one material.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry, Matrix4, Quaternion, Euler, SphereGeometry, Vector2, Vector3 } from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../textures.js'

export { mulberry32 }

// --- Noise (value noise, deterministic) ------------------------------------------------------
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
const fade = (t) => t * t * (3 - 2 * t)
const mix = (a, b, t) => a + (b - a) * t
export function noise(x, y = 0, z = 0) {
  const X = Math.floor(x)
  const Y = Math.floor(y)
  const Z = Math.floor(z)
  const fx = fade(x - X)
  const fy = fade(y - Y)
  const fz = fade(z - Z)
  const k = (i, j) => mix(hash(X, Y + i, Z + j), hash(X + 1, Y + i, Z + j), fx)
  return mix(mix(k(0, 0), k(1, 0), fy), mix(k(0, 1), k(1, 1), fy), fz) * 2 - 1
}
export function fbm3(x, y = 0, z = 0, octaves = 3) {
  let sum = 0
  let amp = 0.5
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, z) * amp
    x *= 2.03
    y *= 2.03
    z *= 2.03
    amp *= 0.5
  }
  return sum
}

// --- Transform, colour, merge ---------------------------------------------------------------------
const m4 = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const vp = new Vector3()
const vs = new Vector3()
// Moves a geometry in place. r = [x, y, z] Euler (YXZ), s = number or [x, y, z].
export function at(geo, x = 0, y = 0, z = 0, r = null, s = 1) {
  e.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0, 'YXZ')
  m4.compose(vp.set(x, y, z), q.setFromEuler(e), Array.isArray(s) ? vs.set(...s) : vs.setScalar(s))
  geo.applyMatrix4(m4)
  return geo
}

const c0 = new Color()
const c1 = new Color()
// paint(geo, '#hex') or paint(geo, (x, y, z, nx, ny, nz, out) => out.set(...)). Linear-space vertex colours.
export function paint(geo, color) {
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  const arr = new Float32Array(pos.count * 3)
  const fixed = typeof color === 'function' ? null : c0.set(color)
  for (let i = 0; i < pos.count; i++) {
    if (!fixed) {
      c1.set('#ffffff')
      color(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i), c1)
    }
    const c = fixed ?? c1
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new BufferAttribute(arr, 3))
  return geo
}
// A painter that blends colour a (bottom) -> b (top) over y0..y1, with a little noise.
const ga = new Color()
const gb = new Color()
export const gradient = (a, b, y0, y1, grain = 0.06, scale = 0.7) => (x, y, z, nx, ny, nz, out) => {
  ga.set(a)
  gb.set(b)
  out.copy(ga).lerp(gb, Math.min(1, Math.max(0, (y - y0) / (y1 - y0))))
  if (grain) out.multiplyScalar(1 + noise(x * scale, y * scale, z * scale) * grain * 2)
}
// Darkens an already painted geometry where fn(x, y, z, nx, ny, nz) < 1 (baked shading).
export function shade(geo, fn) {
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  const col = geo.attributes.color
  for (let i = 0; i < pos.count; i++) {
    const k = fn(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i))
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k)
  }
  return geo
}
export function displace(geo, fn, normals = true) {
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    vp.fromBufferAttribute(pos, i)
    fn(vp)
    pos.setXYZ(i, vp.x, vp.y, vp.z)
  }
  if (normals) geo.computeVertexNormals()
  return geo
}
// How far the wind moves each vertex: fn(x, y, z) -> 0..1.
export function sway(geo, fn) {
  const pos = geo.attributes.position
  const a = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) a[i] = fn(pos.getX(i), pos.getY(i), pos.getZ(i))
  geo.setAttribute('sway', new BufferAttribute(a, 1))
  return geo
}
// Smooth, indexed, no uv: what the painters and noise want.
export function smooth(geo) {
  geo.deleteAttribute('uv')
  geo.deleteAttribute('normal')
  const g = mergeVertices(geo, 1e-3)
  g.computeVertexNormals()
  return g
}
// Hard facets (stones, crystals).
export function facet(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.computeVertexNormals()
  return g
}

// Merges painted geometries into one (non-indexed inputs get a trivial index).
export function merge(list) {
  const out = []
  for (const g of list.flat(Infinity)) {
    if (!g) continue
    const n = g.attributes.position.count
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'sway'].includes(k)) g.deleteAttribute(k)
    if (!g.attributes.color) paint(g, '#ffffff')
    if (!g.attributes.sway) g.setAttribute('sway', new BufferAttribute(new Float32Array(n), 1))
    if (!g.index) {
      const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n)
      for (let i = 0; i < n; i++) idx[i] = i
      g.setIndex(new BufferAttribute(idx, 1))
    }
    g.morphAttributes = {}
    g.clearGroups()
    out.push(g)
  }
  const merged = mergeGeometries(out)
  for (const g of out) g.dispose()
  return merged
}
export const triangles = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3

// --- Shapes ------------------------------------------------------------------------------------------
// Phones build everything with fewer segments (main.js sets this once, before the garden is made).
let detail = 1
export const setDetail = (k) => (detail = k)
// Runs `make` at another level of detail (far-away versions of a model).
export function withDetail(k, make) {
  const old = detail
  detail = k
  try {
    return make()
  } finally {
    detail = old
  }
}
export const seg = (n, least = 4) => (detail >= 1 ? n : Math.max(Math.min(n, least), Math.round(n * detail)))
const segN = seg
export const sphere = (r, w = 14, h = 10) => new SphereGeometry(r, seg(w), seg(h, 3))
export const ico = (r, d = 1) => new IcosahedronGeometry(r, detail < 0.8 && d > 1 ? d - 1 : detail < 0.5 ? 0 : d)
export const cyl = (rt, rb, h, s = 10, hs = 1, open = false) => new CylinderGeometry(rt, rb, h, seg(s), seg(hs, 1), open)
export const lathe = (pts, s = 20) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg(s, 5))
export const extrude = (shape, depth, bevel = 0, bseg = 1, curve = 6) =>
  new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0 && detail > 0.5, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 + Math.round((bseg - 1) * detail), curveSegments: seg(curve, 1) })

// A box with bevelled edges (108 triangles; a plain box at low detail).
export function block(w, h, d, bevel = Math.min(w, h, d) * 0.12) {
  if (detail < 0.8) return new BoxGeometry(w, h, d)
  const g = new BoxGeometry(w, h, d, 3, 3, 3)
  const pos = g.attributes.position
  const half = [w / 2, h / 2, d / 2]
  for (let i = 0; i < pos.count; i++) {
    const v = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    // The two inner rows sit `bevel` from the edge; the outer corners are pulled in by it.
    const out = v.map((a, k) => (Math.abs(Math.abs(a) - half[k]) < 1e-6 ? 2 : 1))
    const edges = out.filter((o) => o === 2).length
    for (let k = 0; k < 3; k++) {
      const s = Math.sign(v[k])
      v[k] = out[k] === 2 ? s * (half[k] - (edges > 1 ? bevel * 0.42 * (edges - 1) : 0)) : s * (half[k] - bevel)
    }
    pos.setXYZ(i, ...v)
  }
  return smooth(g)
}

// A stone: a jittered facet ball, flat underneath.
export function stone(r, rand, detail = 0, squash = 0.7) {
  const g = smooth(new IcosahedronGeometry(r, detail))
  const s = rand() * 100
  displace(g, (v) => {
    v.multiplyScalar(1 + noise(v.x / r * 1.3 + s, v.y / r * 1.3, v.z / r * 1.3 + s) * 0.32)
    v.y *= squash
  }, false)
  return facet(g)
}

// A tube along points [{x,y,z}] with radius r(t).
export function tube(points, r, sides = 7) {
  const seg = segN(sides, 3)
  const n = points.length
  const pos = []
  const idx = []
  const dir = new Vector3()
  const up = new Vector3()
  const a = new Vector3()
  const b = new Vector3()
  const prev = new Vector3()
  const v = points.map((p) => new Vector3(p.x, p.y, p.z))
  for (let i = 0; i < n; i++) {
    dir.subVectors(v[Math.min(n - 1, i + 1)], v[Math.max(0, i - 1)]).normalize()
    if (i === 0) up.set(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0)
    else up.copy(prev)
    a.crossVectors(dir, up).normalize()
    b.crossVectors(a, dir).normalize()
    prev.copy(b)
    const rad = typeof r === 'function' ? r(i / (n - 1)) : r
    for (let k = 0; k < seg; k++) {
      const t = (k / seg) * Math.PI * 2
      pos.push(v[i].x + (a.x * Math.cos(t) + b.x * Math.sin(t)) * rad, v[i].y + (a.y * Math.cos(t) + b.y * Math.sin(t)) * rad, v[i].z + (a.z * Math.cos(t) + b.z * Math.sin(t)) * rad)
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < seg; k++) {
      const p = i * seg + k
      const q2 = i * seg + ((k + 1) % seg)
      idx.push(p, q2, p + seg, q2, q2 + seg, p + seg)
    }
  }
  for (const [ring, flip] of [[0, true], [n - 1, false]]) {
    const c = pos.length / 3
    pos.push(v[ring].x, v[ring].y, v[ring].z)
    for (let k = 0; k < seg; k++) {
      const p = ring * seg + k
      const q2 = ring * seg + ((k + 1) % seg)
      if (flip) idx.push(c, q2, p)
      else idx.push(c, p, q2)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx.reverse())
  g.computeVertexNormals()
  return g
}

// A grass blade or leaf: a curved, tapered strip with a raised middle rib, both sides closed.
// width(t) half-width, bend = how far the tip leans (m, toward +Z), thick = rib height.
export function blade(height, width, bend, thick, parts = 6) {
  const seg = segN(parts, 2)
  const pos = []
  const idx = []
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    const y = height * (t - 0.12 * t * t * (bend / height))
    const z = bend * t * t
    const w = typeof width === 'function' ? width(t) : width * (1 - t ** 2.2) + 0.02
    const h = thick * (1 - t * 0.8)
    pos.push(-w, y, z, 0, y, z + h, w, y, z, 0, y, z - h * 0.6)
  }
  for (let i = 0; i < seg; i++) {
    for (let k = 0; k < 4; k++) {
      const p = i * 4 + k
      const q2 = i * 4 + ((k + 1) % 4)
      idx.push(p, p + 4, q2, q2, p + 4, q2 + 4)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx.reverse())
  g.computeVertexNormals()
  return g
}
