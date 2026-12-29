// Small pictures of 3D things, drawn once into canvases (portraits, Index foods, shop items).
import { AmbientLight, BufferAttribute, Color, DirectionalLight, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderTarget } from 'three'
import { bodyColors } from '../ant/materials.js'
import { specialStill } from '../ant/special.js'
import { buildFoe } from '../foes/models.js'
import { buildBigEgg } from '../world/props.js'
import { buildHeroBody } from '../ant/model.js'
import { foodGeometry } from '../food/models.js'
import { COSMETICS } from '../game/data.js'
import { at, merge, noise, paint, smooth, sphere } from '../world/geo.js'
import { PLOT_DECO, buildEgg } from '../world/mound.js'

let renderer = null
let studio = null
export const initThumbs = (r) => (renderer = r)

// opts: { map, size, yaw, pitch, outline (px) }
export function snapshot(geometry, { map = null, size = 192, yaw = -0.45, pitch = 0.3, outline = 4 } = {}) {
  if (!studio) {
    const scene = new Scene()
    scene.add(new AmbientLight('#ffffff', 2.1))
    const sun = new DirectionalLight('#fff4e0', 2.2)
    sun.position.set(2, 4, 4)
    scene.add(sun)
    studio = { scene, camera: new PerspectiveCamera(24, 1, 0.1, 200), targets: {} }
  }
  const { scene, camera, targets } = studio
  const target = (targets[size] ??= new WebGLRenderTarget(size, size, { samples: 4 }))
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true, map, alphaTest: map ? 0.4 : 0 }))
  mesh.rotation.y = yaw
  scene.add(mesh)
  geometry.computeBoundingSphere()
  const { center, radius } = geometry.boundingSphere
  const c = center.clone().applyAxisAngle(new Vector3(0, 1, 0), yaw)
  const d = radius / Math.sin((camera.fov * Math.PI) / 360) * 0.98
  camera.position.set(c.x, c.y + Math.sin(pitch) * d, c.z + Math.cos(pitch) * d)
  camera.lookAt(c)
  const old = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new Color()), shadow: renderer.shadowMap.autoUpdate, tone: renderer.toneMapping }
  renderer.shadowMap.autoUpdate = false
  renderer.setRenderTarget(target)
  renderer.setClearColor('#000000', 0)
  renderer.clear()
  renderer.render(scene, camera)
  const px = new Uint8Array(size * size * 4)
  renderer.readRenderTargetPixels(target, 0, 0, size, size, px)
  renderer.setRenderTarget(old.target)
  renderer.setClearColor(old.color, old.alpha)
  renderer.shadowMap.autoUpdate = old.shadow
  scene.remove(mesh)
  mesh.material.dispose()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')
  const img = g.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = ((size - 1 - y) * size + x) * 4
      const o = (y * size + x) * 4
      const a = px[i + 3] / 255
      // Render targets are linear: undo the edge's alpha, then encode.
      for (let k = 0; k < 3; k++) img.data[o + k] = a ? 255 * Math.min(1, px[i + k] / 255 / a) ** (1 / 2.2) : 0
      img.data[o + 3] = px[i + 3]
    }
  }
  g.putImageData(img, 0, 0)
  if (!outline) return canvas
  // A dark outline like the lettering's: the silhouette stamped around, the picture on top.
  const dark = document.createElement('canvas')
  dark.width = dark.height = size
  const k = dark.getContext('2d')
  k.drawImage(canvas, 0, 0)
  k.globalCompositeOperation = 'source-in'
  k.fillStyle = '#17131c'
  k.fillRect(0, 0, size, size)
  const out = document.createElement('canvas')
  out.width = out.height = size
  const f = out.getContext('2d')
  const inner = 1 - (outline * 2.4) / size
  const pad = (size * (1 - inner)) / 2
  for (let i = 0; i < 14; i++) f.drawImage(dark, pad + Math.cos((i / 14) * 6.283) * outline, pad + Math.sin((i / 14) * 6.283) * outline, size * inner, size * inner)
  f.drawImage(canvas, pad, pad, size * inner, size * inner)
  return out
}

const urls = new Map()
const once = (key, make) => {
  if (!urls.has(key)) {
    try {
      urls.set(key, make().toDataURL())
    } catch (err) {
      console.warn('[thumb]', key, err)
      urls.set(key, '')
    }
  }
  return urls.get(key)
}
export const foodPicture = (type) => once(`food:${type}`, () => snapshot(foodGeometry(type), { size: 128, yaw: type === 'cheese' ? 0.5 : -0.4, pitch: 0.42 }))

// A special ant, an egg, a drink's bottle is drawn in ui/icons.js.
export const antPictureOf = (kind) => once(`ant:${kind}`, () => {
  const g = specialStill(kind)
  const c = snapshot(g, { size: 144, yaw: -0.55, pitch: 0.36, outline: 3 })
  g.dispose()
  return c
})
export const eggPictureOf = (id, look, n) => once(`bigegg:${id}`, () => snapshot(buildBigEgg(look, n), { size: 144, outline: 3 }))
export const foePictureOf = (kind) => once(`foe:${kind}`, () => {
  const g = buildFoe(kind)
  const c = snapshot(g, { size: 128, yaw: -0.5, pitch: 0.3, outline: 3 })
  g.dispose()
  return c
})

// The body with a plain round ant head, for the shop.
function antPicture() {
  const body = buildHeroBody()
  const tint = [...body.attributes.tint.array]
  const head = at(paint(smooth(sphere(0.55, 14, 10)), (x, y, z, nx, ny, nz, out) => out.setScalar(0.62 + 0.38 * (0.5 + 0.5 * ny))), 0, 1.5, 0.98, null, [1, 1.05, 0.95])
  const eyes = [-1, 1].map((s) => at(paint(sphere(0.15, 10, 8), '#ffffff'), s * 0.27, 1.62, 1.42))
  const pupils = [-1, 1].map((s) => at(paint(sphere(0.08, 8, 6), '#17131c'), s * 0.28, 1.63, 1.54))
  const extra = [head, ...eyes, ...pupils]
  extra.forEach((g, i) => tint.push(...new Array(g.attributes.position.count).fill(i ? 0 : 1)))
  const g = merge([body, ...extra])
  g.setAttribute('tint', new BufferAttribute(new Float32Array(tint), 1))
  return g
}
let bodyGeo = null
export function cosmeticPicture(slot, id) {
  const item = COSMETICS[slot].items[id]
  if (slot === 'body') {
    return once(`body:${id}`, () => {
      bodyGeo ??= antPicture()
      const { a, b } = bodyColors(id)
      const g = bodyGeo.clone()
      const col = g.attributes.color
      const tint = g.attributes.tint
      for (let i = 0; i < col.count; i++) {
        if (tint.getX(i) < 0.5) continue // the eyes
        const band = tint.getX(i) > 1.9 && Math.sin((tint.getX(i) - 3) * 9 + 1.2) > 0.6
        const c = band ? b : a
        col.setXYZ(i, col.getX(i) * c.r, col.getY(i) * c.g, col.getZ(i) * c.b)
      }
      return snapshot(g, { size: 128, yaw: -0.75, pitch: 0.42, outline: 3 })
    })
  }
  if (slot === 'egg') {
    return once(`egg:${id}`, () => {
      const g = buildEgg()
      const a = new Color(item.color)
      const b = new Color(item.spots ?? item.color)
      const base = [...g.attributes.color.array]
      paint(g, (x, y, z, nx, ny, nz, out) => out.copy(noise(x * 5 + 3, y * 5, z * 5) > 0.25 ? b : a))
      g.attributes.color.array.forEach((c, i, arr) => (arr[i] = c * base[i]))
      return snapshot(g, { size: 128, outline: 3 })
    })
  }
  if (slot === 'deco' && PLOT_DECO[id]) return once(`deco:${id}`, () => snapshot(PLOT_DECO[id](), { size: 128, outline: 3 }))
  if (slot === 'trail' && item.color) {
    return once(`trail:${id}`, () => {
      const c = document.createElement('canvas')
      c.width = c.height = 128
      const g = c.getContext('2d')
      for (let i = 0; i < 9; i++) {
        const r = 5 + i * 1.7
        g.beginPath()
        g.arc(18 + i * 11.5, 88 - Math.sin(i * 0.9) * 22 - i * 4, r, 0, 7)
        g.fillStyle = item.color
        g.strokeStyle = '#17131c'
        g.lineWidth = 4
        g.stroke()
        g.fill()
      }
      return c
    })
  }
  return ''
}
