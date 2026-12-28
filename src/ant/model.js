// The ant's body, built in code in three versions that share one set of proportions (facing +Z, feet at 0):
//   buildHeroBody()     a skinned mesh for players: 17 bones, one draw call
//   buildFollowerBody() lighter, legs moved by the vertex shader (swarm.js)
//   buildFarBody()      ~90 triangles for ants far away, coloured per instance
// The head is the player's Bloxity head (look.js), standing on the neck at NECK.
import { Bone, BufferAttribute, BufferGeometry, Skeleton, SkinnedMesh, Vector3 } from 'three'
import { at, cyl, displace, ico, merge, paint, smooth, sphere, tube } from '../world/geo.js'

export const NECK = { x: 0, y: 0.98, z: 0.62 }
export const HEAD_SCALE = 0.72 // rig units (a head is 1.6) -> metres
export const FOLLOWER_SCALE = 0.62
export const HIP_Y = 0.72

// side -1 left / +1 right, row 0 front .. 2 back. Hip, knee and foot in model space.
export const LEGS = []
for (const row of [0, 1, 2]) {
  for (const side of [-1, 1]) {
    const spread = [0.62, 0.02, -0.68][row]
    LEGS.push({
      side,
      row,
      hip: new Vector3(side * 0.27, HIP_Y, 0.26 - row * 0.27),
      knee: new Vector3(side * 0.82, 1.12, 0.26 - row * 0.27 + spread * 0.55),
      foot: new Vector3(side * 1.22, 0.02, 0.26 - row * 0.27 + spread * 1.15),
      // Tripod gait: left-front, right-middle and left-back step together.
      phase: (row + (side > 0 ? 1 : 0)) % 2 ? Math.PI : 0,
    })
  }
}

const shadeBody = (dark = 0.62) => (x, y, z, nx, ny, nz, out) => out.setScalar(dark + (1 - dark) * (0.5 + 0.5 * ny))

function abdomen(w, h) {
  const g = smooth(sphere(1, w, h))
  displace(g, (v) => {
    // Pear shaped, pointed at the back, with soft rings.
    const ring = 1 + Math.sin(v.z * 9) * 0.022
    const k = (1 - Math.max(0, -v.z) ** 2 * 0.28) * ring
    v.set(v.x * 0.6 * k, v.y * 0.56 * k, v.z * 0.86)
  })
  return at(g, 0, 0, 0, [-0.2, 0, 0])
}
const limb = (a, b, r0, r1, seg) => tube([a, b.clone().lerp(a, 0.5), b], (t) => r0 + (r1 - r0) * t + Math.sin(t * Math.PI) * r0 * 0.18, seg)

// Marks: tint 1 = body colour, 2..4 = the banded gaster, 0 = as painted.
function mark(geo, tint) {
  const n = geo.attributes.position.count
  const a = new Float32Array(n)
  const p = geo.attributes.position
  for (let i = 0; i < n; i++) a[i] = typeof tint === 'function' ? tint(p.getX(i), p.getY(i), p.getZ(i)) : tint
  geo.setAttribute('tint', new BufferAttribute(a, 1))
  return geo
}

// Merges parts and fills their extra attributes: { geo, tint, bone } / { geo, tint, leg }.
function assemble(parts, extra) {
  const total = parts.reduce((n, p) => n + p.geo.attributes.position.count, 0)
  const tint = new Float32Array(total)
  const out = {}
  for (const [name, size] of Object.entries(extra)) out[name] = new Float32Array(total * size)
  let o = 0
  for (const p of parts) {
    const n = p.geo.attributes.position.count
    mark(p.geo, p.tint)
    tint.set(p.geo.attributes.tint.array, o)
    for (const [name, size] of Object.entries(extra)) for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[name][(o + i) * size + k] = p[name]?.[k] ?? 0
    o += n
  }
  const geo = merge(parts.map((p) => p.geo))
  geo.deleteAttribute('sway')
  geo.setAttribute('tint', new BufferAttribute(tint, 1))
  for (const [name, size] of Object.entries(extra)) geo.setAttribute(name, new BufferAttribute(out[name], size))
  return geo
}

// The gaster carries its own length coordinate (3 +- 0.9): the shader draws the bands from it.
const bands = (x, y, z) => 3 + z

// --- Player ants --------------------------------------------------------------------------------------
export const BONES = ['body', 'gaster', 'neck', 'antL', 'antR', 'antL2', 'antR2', ...LEGS.flatMap((_, i) => [`leg${i}`, `shin${i}`])]
export function buildHeroBody() {
  const bi = Object.fromEntries(BONES.map((n, i) => [n, i]))
  const parts = []
  const add = (geo, bone, tint = 1, painter = shadeBody()) => parts.push({ geo: painter ? paint(geo, painter) : geo, tint, bone: [bi[bone]] })
  // Thorax: three overlapping bumps, then the thin waist, then the gaster.
  for (const [z, y, r] of [[0.36, 0.86, 0.33], [0.05, 0.87, 0.36], [-0.27, 0.8, 0.29]]) add(at(smooth(sphere(r, 14, 10)), 0, y, z, null, [0.94, 0.96, 1.1]), 'body')
  add(at(smooth(sphere(0.17, 10, 7)), 0, 0.8, -0.58), 'body')
  const g = abdomen(20, 16)
  parts.push({ geo: at(paint(g, shadeBody()), 0, 0.92, -1.24), tint: (x, y, z) => bands(x, y, z + 1.24), bone: [bi.gaster] })
  // Neck.
  add(at(cyl(0.17, 0.22, 0.34, 10), 0, 0.98, 0.56, [0.75, 0, 0]), 'body')
  LEGS.forEach((l, i) => {
    add(limb(l.hip, l.knee, 0.135, 0.095, 7), `leg${i}`)
    add(at(smooth(sphere(0.125, 8, 6)), l.knee.x, l.knee.y, l.knee.z), `shin${i}`)
    add(limb(l.knee, l.foot, 0.095, 0.05, 6), `shin${i}`)
    add(at(smooth(sphere(0.1, 7, 5)), l.foot.x, 0.07, l.foot.z, null, [1, 0.7, 1.3]), `shin${i}`, 1, (x, y, z, nx, ny, nz, out) => out.setScalar(0.5))
  })
  // Elbowed antennae on the forehead's corners.
  const s = HEAD_SCALE
  for (const side of [-1, 1]) {
    const a = new Vector3(NECK.x + side * 0.36 * s, NECK.y + 1.5 * s, NECK.z + 0.55 * s)
    const b = new Vector3(a.x + side * 0.28, a.y + 0.5, a.z + 0.2)
    const c = new Vector3(b.x + side * 0.12, b.y + 0.06, b.z + 0.55)
    const n = side < 0 ? 'L' : 'R'
    add(limb(a, b, 0.05, 0.04, 6), `ant${n}`)
    add(limb(b, c, 0.045, 0.045, 6), `ant${n}2`)
    add(at(smooth(sphere(0.085, 8, 6)), c.x, c.y, c.z), `ant${n}2`)
  }
  const geo = assemble(parts, { bone: 1 })
  const n = geo.attributes.position.count
  const idx = new Uint16Array(n * 4)
  const w = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    idx[i * 4] = geo.attributes.bone.array[i]
    w[i * 4] = 1
  }
  geo.deleteAttribute('bone')
  geo.setAttribute('skinIndex', new BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new BufferAttribute(w, 4))
  return geo
}
// A fresh skeleton + mesh over the shared geometry.
export function makeHeroMesh(geometry, material) {
  const bones = Object.fromEntries(BONES.map((n) => [n, Object.assign(new Bone(), { name: n })]))
  const place = (name, parent, p) => {
    const b = bones[name]
    const o = parent?.userData.at ?? new Vector3()
    b.userData.at = new Vector3(p.x, p.y, p.z)
    b.position.set(p.x - o.x, p.y - o.y, p.z - o.z)
    b.userData.rest = b.position.clone()
    parent?.add(b)
  }
  place('body', null, { x: 0, y: HIP_Y, z: 0 })
  place('gaster', bones.body, { x: 0, y: 0.82, z: -0.62 })
  place('neck', bones.body, NECK)
  const s = HEAD_SCALE
  for (const side of [-1, 1]) {
    const n = side < 0 ? 'L' : 'R'
    const a = { x: NECK.x + side * 0.36 * s, y: NECK.y + 1.5 * s, z: NECK.z + 0.55 * s }
    place(`ant${n}`, bones.neck, a)
    place(`ant${n}2`, bones[`ant${n}`], { x: a.x + side * 0.28, y: a.y + 0.5, z: a.z + 0.2 })
  }
  LEGS.forEach((l, i) => {
    place(`leg${i}`, bones.body, l.hip)
    place(`shin${i}`, bones[`leg${i}`], l.knee)
  })
  const mesh = new SkinnedMesh(geometry, material)
  mesh.add(bones.body)
  mesh.updateMatrixWorld(true)
  mesh.bind(new Skeleton(BONES.map((n) => bones[n])))
  mesh.castShadow = true
  mesh.frustumCulled = false
  return { mesh, bones }
}

// --- Colony ants ------------------------------------------------------------------------------------------
// leg = [hip x, hip z, side, phase + 10] (0 = not a leg); head parts are added per look in look.js.
export function followerParts() {
  const parts = []
  const add = (geo, extra = {}) => parts.push({ geo: paint(geo, shadeBody()), tint: 1, ...extra })
  add(at(smooth(ico(0.42, 1)), 0, 0.86, 0.06, null, [0.85, 0.85, 1.45]))
  parts.push({ geo: at(paint(abdomen(10, 8), shadeBody()), 0, 0.92, -1.2), tint: (x, y, z) => bands(x, y, z + 1.2) })
  for (const l of LEGS) {
    const leg = [l.hip.x, l.hip.z, l.side, l.phase + 10]
    add(tube([l.hip, l.knee, l.foot], (t) => 0.12 - t * 0.055, 4), { leg })
  }
  return parts
}
export const assembleFollower = (parts) => assemble(parts, { leg: 4, uvs: 2 })

// A leg as two upright strips, seen from both sides (8 triangles).
function flatLeg({ hip, knee, foot }) {
  const w = 0.11
  const p = [hip, knee, foot].flatMap((v, i) => [v.x, v.y - w * (1 - i * 0.3), v.z, v.x, v.y + w * (1 - i * 0.3), v.z])
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(p.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3))
  g.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4])
  return g
}
// Far away: flat legs, box head. part 1 = body, 2 = skin, 3 = hair.
export function buildFarBody() {
  const parts = []
  const add = (geo, part, extra) => parts.push({ geo: paint(geo, shadeBody(0.55)), tint: part, ...extra })
  add(at(smooth(ico(0.42, 0)), 0, 0.86, 0.06, null, [0.85, 0.85, 1.45]), 1)
  add(at(smooth(ico(0.62, 0)), 0, 0.92, -1.2, null, [1, 0.95, 1.4]), 1)
  const s = 1.6 * HEAD_SCALE
  add(at(smooth(cyl(s * 0.68, s * 0.68, s, 4)), NECK.x, NECK.y + s / 2, NECK.z, [0, Math.PI / 4, 0]), 2)
  add(at(smooth(cyl(s * 0.72, s * 0.76, s * 0.42, 4)), NECK.x, NECK.y + s * 0.86, NECK.z - 0.05, [0, Math.PI / 4, 0]), 3)
  for (const l of LEGS) add(flatLeg(l), 1, { leg: [l.hip.x, l.hip.z, l.side, l.phase + 10] })
  return assemble(parts, { leg: 4 })
}

