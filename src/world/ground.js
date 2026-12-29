// The ground: a lawn with a painted blade texture and slow colour drift, soil patches for the plots and
// the Team Lift clearing, and a field of small instanced grass tufts that follows the player around.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, MeshLambertMaterial, Mesh, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Vector2, Vector3, Vector4, CircleGeometry, Group,
} from 'three'
import { AREA } from '../config.js'
import { worldify } from './materials.js'
import { at, merge, mulberry32, noise, paint } from './geo.js'
import { rampOf } from '../game/terrain.js'

// Tileable lawn: layered short strokes, light tips over dark roots.
let lawnMap = null
let soilMap = null
export const lawnTexture = () => (lawnMap ??= paintLawn())
export const soilTexture = () => (soilMap ??= paintSoil())
function paintLawn(size = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const rand = mulberry32(11)
  g.fillStyle = '#3aa61f'
  g.fillRect(0, 0, size, size)
  const tones = ['#2f9419', '#38a61f', '#43b625', '#50c42b', '#63d334', '#2c8a1a']
  for (let i = 0; i < 15000; i++) {
    const x = rand() * size
    const y = rand() * size
    const len = 5 + rand() * 12
    const lean = (rand() - 0.5) * 9
    g.strokeStyle = tones[Math.floor(rand() ** (1 - (i / 15000) * 0.4) * tones.length)]
    g.globalAlpha = 0.55 + rand() * 0.45
    g.lineWidth = 1.2 + rand() * 1.6
    for (const ox of [0, x < 20 ? size : x > size - 20 ? -size : null]) {
      for (const oy of [0, y < 20 ? size : y > size - 20 ? -size : null]) {
        if (ox === null || oy === null) continue
        g.beginPath()
        g.moveTo(x + ox, y + oy)
        g.quadraticCurveTo(x + ox + lean * 0.3, y + oy - len * 0.6, x + ox + lean, y + oy - len)
        g.stroke()
      }
    }
  }
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

function paintSoil(size = 256) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const rand = mulberry32(23)
  g.fillStyle = '#86503c'
  g.fillRect(0, 0, size, size)
  const dots = ['#724030', '#98604a', '#824c3a', '#a96f53', '#673a2b', '#b57f62']
  for (let i = 0; i < 2600; i++) {
    const r = 0.8 + rand() ** 3 * 6
    g.globalAlpha = 0.22 + rand() * 0.4
    g.fillStyle = dots[Math.floor(rand() * dots.length)]
    const x = rand() * size
    const y = rand() * size
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      if (x + ox < -8 || x + ox > size + 8 || y + oy < -8 || y + oy > size + 8) continue
      g.beginPath()
      g.ellipse(x + ox, y + oy, r, r * (0.6 + rand() * 0.4), rand() * 3, 0, 7)
      g.fill()
    }
  }
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

export const planarUv = (geo, scale) => {
  const pos = geo.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) * scale
    uv[i * 2 + 1] = pos.getZ(i) * scale
  }
  geo.setAttribute('uv', new BufferAttribute(uv, 2))
  return geo
}

export function buildGround() {
  const { half, plots, plotSize, middle } = AREA
  const root = new Group()
  // Lawn, with slow patches of lighter and darker green in the vertex colours.
  const lawn = new PlaneGeometry(half.x * 2 + 160, half.z * 2 + 160, 64, 48)
  lawn.rotateX(-Math.PI / 2)
  planarUv(lawn, 1 / 11)
  paint(lawn, (x, y, z, nx, ny, nz, out) => {
    const n = noise(x * 0.035, 3, z * 0.035) * 0.6 + noise(x * 0.09, 7, z * 0.09) * 0.4
    out.setRGB(1 + n * 0.22, 1 + n * 0.1, 0.95 - n * 0.2)
  })
  const lawnMat = worldify(new MeshLambertMaterial({ map: lawnTexture(), vertexColors: true }), { grain: 0.2, fade: false })
  const lawnMesh = new Mesh(lawn, lawnMat)
  lawnMesh.receiveShadow = true
  root.add(lawnMesh)

  // Soil: the plots, slightly raised, and the round clearing.
  const soil = []
  for (const p of plots) {
    const g = new PlaneGeometry(plotSize, plotSize, 10, 10)
    g.rotateX(-Math.PI / 2)
    paint(g, (x, y, z, nx, ny, nz, out) => {
      const edge = Math.max(Math.abs(x), Math.abs(z)) / (plotSize / 2)
      const k = 0.98 + noise(x * 0.2 + p.x, 0, z * 0.2 + p.z) * 0.2 - Math.max(0, edge - 0.82) * 0.9
      out.setRGB(k, k, k)
    })
    soil.push(at(g, p.x, 0.05, p.z, [0, p.yaw, 0]))
  }
  const disc = new CircleGeometry(middle.r, 40)
  disc.rotateX(-Math.PI / 2)
  paint(disc, (x, y, z, nx, ny, nz, out) => {
    const k = 1.18 - Math.hypot(x, z) / middle.r * 0.25
    out.setRGB(k * 1.08, k * 1.04, k)
  })
  soil.push(at(disc, middle.x, 0.04, middle.z))
  const soilGeo = planarUv(merge(soil), 1 / 7)
  const soilMat = worldify(new MeshLambertMaterial({ map: soilTexture(), vertexColors: true }), { grain: 0.16, fade: false })
  const soilMesh = new Mesh(soilGeo, soilMat)
  soilMesh.receiveShadow = true
  root.add(soilMesh)
  return root
}

// --- Small grass around the player ---------------------------------------------------------------------
// `count` tufts live in a square that is wrapped around the camera's focus in the vertex shader, so the
// lawn looks endless for a fixed cost. Tufts shrink to nothing on soil and at the square's edge.
const FIELD = 62 // m across
export function createLawn(scene, max) {
  const rand = mulberry32(5)
  // Four flat, tapered blades (3 triangles each, drawn from both sides).
  const pos = []
  const col = []
  const idx = []
  const root = new Color('#2c9018')
  const tip = new Color('#8dea48')
  const mid = root.clone().lerp(tip, 0.5)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rand()
    const h = 0.5 + rand() * 0.5
    const w = 0.09
    const lean = 0.25 + rand() * 0.3
    const s = Math.sin(a)
    const c = Math.cos(a)
    const n = pos.length / 3
    for (const [x, y, z, k] of [[-w, 0, 0, root], [w, 0, 0, root], [-w * 0.75, h * 0.55, lean * 0.3, mid], [w * 0.75, h * 0.55, lean * 0.3, mid], [0, h, lean, tip]]) {
      const zz = z + 0.1
      pos.push(x * c + zz * s, y, -x * s + zz * c)
      col.push(k.r, k.g, k.b)
    }
    idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  geo.setIndex(idx)
  const spots = new Float32Array(max * 4)
  for (let i = 0; i < max; i++) {
    spots[i * 4] = rand() * FIELD
    spots[i * 4 + 1] = rand() * FIELD
    spots[i * 4 + 2] = rand() * 6.28
    spots[i * 4 + 3] = 0.5 + rand() * 0.6
  }
  geo.setAttribute('spot', new InstancedBufferAttribute(spots, 4))
  // Where no grass grows: up to six boxes (x, z, half width, half depth), set for each zone.
  const boxes = AREA.plots.map((p) => new Vector4(p.x, p.z, AREA.plotSize / 2 + 0.9, AREA.plotSize / 2 + 0.9))
  while (boxes.length < 8) boxes.push(new Vector4(9999, 9999, 0, 0))
  const local = {
    uBoxes: { value: boxes },
    uMiddle: { value: new Vector3(AREA.middle.x, AREA.middle.z, AREA.middle.r) },
    uHalf: { value: new Vector2(AREA.half.x + 2, AREA.half.z + 2) },
  }
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  worldify(mat, {
    grain: 0,
    fade: false,
    extraVertex: /* glsl */ `
      vec2 base = mod(spot.xy - uFocus.xz + ${(FIELD / 2).toFixed(1)}, ${FIELD.toFixed(1)}) - ${(FIELD / 2).toFixed(1)} + uFocus.xz;
      float keep = 1.0 - smoothstep(${(FIELD * 0.36).toFixed(1)}, ${(FIELD * 0.5).toFixed(1)}, length(base - uFocus.xz));
      for (int i = 0; i < ${boxes.length}; i++) {
        vec2 d = abs(base - uBoxes[i].xy);
        keep *= step(0.0, max(d.x - uBoxes[i].z, d.y - uBoxes[i].w));
      }
      keep *= step(uMiddle.z, length(base - uMiddle.xy)) * step(abs(base.x), uHalf.x) * step(abs(base.y), uHalf.y);
      float size = spot.w * keep;
      float ca = cos(spot.z), sa = sin(spot.z);
      transformed = vec3(transformed.x * ca + transformed.z * sa, transformed.y, -transformed.x * sa + transformed.z * ca) * size;
      float bend = sin(uTime * 1.9 + base.x * 0.35 + base.y * 0.22) * transformed.y * transformed.y * 0.22;
      // Bends away from the ant walking through it.
      vec2 away = base - uFocus.xz;
      float press = max(0.0, 1.0 - length(away) / 1.7) * transformed.y;
      transformed.xz += vec2(bend, bend * 0.5) + normalize(away + 0.001) * press * 0.9;
      transformed.y *= 1.0 - press * 0.5;
      transformed.xz += base;`,
  })
  const patch = mat.onBeforeCompile
  mat.onBeforeCompile = (s) => {
    patch(s)
    Object.assign(s.uniforms, local)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 spot;\nuniform vec3 uFocus;\nuniform vec4 uBoxes[${boxes.length}];\nuniform vec3 uMiddle;\nuniform vec2 uHalf;`)
      // Lit like the ground under it, so the field reads as one lawn.
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
  }
  mat.customProgramCacheKey = () => 'lawn'
  const mesh = new InstancedMesh(geo, mat, max)
  for (let i = 0; i < max; i++) mesh.instanceMatrix.array.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], i * 16)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  scene.add(mesh)
  let grass = true
  let wanted = 0
  return {
    // The lawn of a zone (or none).
    setArea(area) {
      grass = area.look.ground === 'lawn'
      const list = area.plots.length
        ? area.plots.map((p) => [p.x, p.z, area.plotSize / 2 + 0.9, area.plotSize / 2 + 0.9])
        : [...area.terraces.flatMap((t, i) => { const r = rampOf(area, i); return [[t.x, t.z, t.w / 2 + 0.2, t.d / 2 + 0.2], ...(r ? [[r.x, r.z, r.hx, r.hz]] : [])] }), ...area.props.filter((o) => o.kind === 'planter').map((o) => [o.x, o.z, o.w / 2 + 0.4, o.d / 2 + 0.4])]
      boxes.forEach((b, i) => b.set(...(list[i] ?? [9999, 9999, 0, 0])))
      local.uMiddle.value.set(area.middle.x, area.middle.z, area.middle.r)
      local.uHalf.value.set(area.half.x + 2, area.half.z + 2)
      mat.color.set(area.look.tint ?? '#ffffff')
      this.setCount(wanted)
    },
    setCount(n) {
      wanted = n
      mesh.count = Math.min(max, Math.round(n))
      mesh.visible = grass && mesh.count > 0
    },
  }
}
