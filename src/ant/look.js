// A player's look -> what their ants need. The Bloxity rig is dressed off-screen (the platform's character
// kit when it is switched on, else avatar/loader.js), then everything on the head bone (head, face, hair, hat,
// mask) is cut out and packed into one geometry with one small texture:
//   { head: geometry for the player's ant, follower: body + light head for the colony, texture, skin, hair,
//     portrait: canvas }
// A look is a JSON string: { eq: getEquipped(), pr: getProportions(), key: outfit key } (ids only, no URLs)
// or { local: n } for a built-in face. Looks are cached and shared by everyone wearing them.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, LinearMipmapLinearFilter, Matrix4, NearestFilter, SRGBColorSpace, Vector3 } from 'three'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { loadBaseCharacter } from '../avatar/character.js'
import { applyProportions, attachEquippedAccessories } from '../avatar/loader.js'
import { characterFor, sdk, skinUrlFor } from '../bloxity.js'
import { snapshot } from '../ui/thumb.js'
import { at, block } from '../world/geo.js'
import { HEAD_SCALE, NECK, assembleFollower, followerParts } from './model.js'

const ATLAS = 512
const CELL = 248 // four cells and a white strip along the bottom
const FOLLOWER_HEAD_TRIS = 300
const WHITE = [0.5, 1 - 5 / ATLAS]

export const localLook = (n) => JSON.stringify({ local: n })

// --- Cutting the head out of a dressed rig -------------------------------------------------------------------
const v = new Vector3()
const neckPos = new Vector3()
function cutHead(root) {
  root.updateMatrixWorld(true)
  const neck = root.getObjectByName('Neck1')
  if (!neck) return []
  neck.getWorldPosition(neckPos)
  const unit = 1 / (root.scale.x || 1)
  const toHead = new Matrix4().makeScale(unit, unit, unit).multiply(new Matrix4().makeTranslation(-neckPos.x, -neckPos.y, -neckPos.z))
  const pieces = []
  root.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return
    const g = o.geometry
    let keep = null
    if (o.isSkinnedMesh) {
      const bones = o.skeleton.bones.map((b) => b.name.startsWith('Neck1'))
      if (!bones.some(Boolean)) return
      const si = g.attributes.skinIndex
      const sw = g.attributes.skinWeight
      keep = (i) => {
        let best = 0
        for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k
        return bones[si.getComponent(i, best)]
      }
    } else {
      let p = o.parent
      while (p && p !== neck) p = p.parent
      if (!p) return
    }
    const idx = g.index
    const count = idx ? idx.count : g.attributes.position.count
    const uvA = g.attributes.uv
    const pos = []
    const uv = []
    for (let i = 0; i < count; i += 3) {
      const tri = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k))
      if (keep && !tri.every(keep)) continue
      for (const a of tri) {
        o.getVertexPosition(a, v).applyMatrix4(o.matrixWorld).applyMatrix4(toHead)
        pos.push(v.x, v.y, v.z)
        uv.push(uvA ? uvA.getX(a) : 0, uvA ? uvA.getY(a) : 0)
      }
    }
    if (!pos.length) return
    const mat = Array.isArray(o.material) ? o.material[0] : o.material
    pieces.push({ pos, uv, image: uvA ? mat?.map?.image ?? null : null, flipY: mat?.map?.flipY ?? false, color: mat?.color ?? new Color(1, 1, 1), skin: o.isSkinnedMesh })
  })
  return pieces
}

// Built-in hair for looks with none (offline play, test neighbours).
const LOCAL = [
  { hair: '#5b3420', style: 'short' }, { hair: '#2b2530', style: 'long' }, { hair: '#d8a13a', style: 'spiky' },
  { hair: '#7b3fb0', style: 'long' }, { hair: '#e8e4f2', style: 'short' }, { hair: '#1f8a8a', style: 'spiky' },
]
function localHair(n) {
  const { hair, style } = LOCAL[n % LOCAL.length]
  const list = [at(block(1.78, 0.42, 1.78, 0.08), 0, 1.62, 0), at(block(1.78, 0.95, 0.36, 0.08), 0, 1.15, -0.78)]
  for (const s of [-1, 1]) list.push(at(block(0.2, style === 'long' ? 1.35 : 0.6, 1.2, 0.05), s * 0.86, style === 'long' ? 0.85 : 1.2, -0.3))
  list.push(at(block(0.95, 0.24, 0.2, 0.05), -0.36, 1.4, 0.86), at(block(0.6, 0.16, 0.2, 0.05), 0.5, 1.44, 0.86))
  if (style === 'spiky') for (let i = 0; i < 5; i++) list.push(at(block(0.34, 0.5, 0.34, 0.06), (i - 2) * 0.36, 1.95 - Math.abs(i - 2) * 0.05, 0.1 - (i % 2) * 0.5, [0.3 * ((i % 2) * 2 - 1), 0.4, 0]))
  return list.map((g) => {
    const t = g.toNonIndexed()
    return { pos: [...t.attributes.position.array], uv: new Array(t.attributes.position.count * 2).fill(0), image: null, color: new Color(hair), skin: false }
  })
}

// --- One texture for all pieces ---------------------------------------------------------------------------------
function pack(pieces) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = ATLAS
  const g = canvas.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingEnabled = false
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, ATLAS, ATLAS)
  const cells = new Map()
  for (const p of pieces) {
    let cell = null
    if (p.image && p.image.width) {
      cell = cells.get(p.image)
      if (!cell && cells.size < 4) {
        const i = cells.size
        cell = { x: (i % 2) * (ATLAS / 2) + 4, y: Math.floor(i / 2) * (CELL + 2) }
        g.clearRect(cell.x - 4, cell.y, ATLAS / 2, CELL)
        g.drawImage(p.image, cell.x, cell.y, CELL, CELL)
        cells.set(p.image, cell)
      }
    }
    for (let i = 0; i < p.uv.length; i += 6) {
      if (!cell) {
        for (let k = 0; k < 6; k += 2) {
          p.uv[i + k] = WHITE[0]
          p.uv[i + k + 1] = WHITE[1]
        }
        continue
      }
      // Whole-tile offsets are dropped per triangle; what still reaches outside is clamped.
      const ou = Math.floor(Math.min(p.uv[i], p.uv[i + 2], p.uv[i + 4]) + 1e-4)
      const ov = Math.floor(Math.min(p.uv[i + 1], p.uv[i + 3], p.uv[i + 5]) + 1e-4)
      for (let k = 0; k < 6; k += 2) {
        const u = Math.min(0.999, Math.max(0.001, p.uv[i + k] - ou))
        let w = Math.min(0.999, Math.max(0.001, p.uv[i + k + 1] - ov))
        if (p.flipY) w = 1 - w
        p.uv[i + k] = (cell.x + u * CELL) / ATLAS
        p.uv[i + k + 1] = (cell.y + w * CELL) / ATLAS
      }
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = NearestFilter
  texture.minFilter = LinearMipmapLinearFilter
  // Mean colours, for ants too far away to show a face.
  const data = g.getImageData(0, 0, ATLAS, ATLAS).data
  const mean = (list, wanted = () => true) => {
    const out = new Color(0, 0, 0)
    const c = new Color()
    let n = 0
    for (const p of list) {
      for (let i = 0; i < p.uv.length; i += 6) {
        if (!wanted(p, (i / 2) * 3)) continue
        const x = Math.floor(((p.uv[i] + p.uv[i + 2] + p.uv[i + 4]) / 3) * ATLAS)
        const y = Math.floor(((p.uv[i + 1] + p.uv[i + 3] + p.uv[i + 5]) / 3) * ATLAS)
        const o = (Math.min(ATLAS - 1, y) * ATLAS + Math.min(ATLAS - 1, x)) * 4
        if (data[o + 3] < 100) continue
        c.setRGB(data[o] / 255, data[o + 1] / 255, data[o + 2] / 255, SRGBColorSpace).multiply(p.color)
        out.add(c)
        n++
      }
    }
    return n ? out.multiplyScalar(1 / n) : null
  }
  const skin = mean(pieces.filter((p) => p.skin)) ?? new Color('#e8b98a')
  // Bare heads: whatever is painted on the crown.
  const crown = (p, k) => Math.min(p.pos[k + 1], p.pos[k + 4], p.pos[k + 7]) > 1.4
  return { texture, skin, hair: mean(pieces.filter((p) => !p.skin)) ?? mean(pieces, crown) ?? skin.clone() }
}

function toGeometry(pieces) {
  const n = pieces.reduce((k, p) => k + p.pos.length / 3, 0)
  const pos = new Float32Array(n * 3)
  const uv = new Float32Array(n * 2)
  const col = new Float32Array(n * 3)
  let o = 0
  for (const p of pieces) {
    pos.set(p.pos, o * 3)
    uv.set(p.uv, o * 2)
    for (let i = 0; i < p.pos.length / 3; i++) col.set([p.color.r, p.color.g, p.color.b], (o + i) * 3)
    o += p.pos.length / 3
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

// Fewer triangles by snapping corners together on a grid; every corner keeps its own uv.
function decimate(p, target) {
  if (p.pos.length / 9 <= target) return p
  for (let res = 16; res >= 3; res--) {
    const cells = new Map()
    const key = (i) => `${Math.round((p.pos[i] / 1.8) * res)},${Math.round((p.pos[i + 1] / 1.8) * res)},${Math.round((p.pos[i + 2] / 1.8) * res)}`
    for (let i = 0; i < p.pos.length; i += 3) {
      const k = key(i)
      const c = cells.get(k) ?? [0, 0, 0, 0]
      c[0] += p.pos[i]
      c[1] += p.pos[i + 1]
      c[2] += p.pos[i + 2]
      c[3]++
      cells.set(k, c)
    }
    const pos = []
    const uv = []
    const seen = new Set()
    for (let i = 0; i < p.pos.length; i += 9) {
      const ks = [key(i), key(i + 3), key(i + 6)]
      if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) continue
      const id = [...ks].sort().join('|')
      if (seen.has(id)) continue
      seen.add(id)
      for (let k = 0; k < 3; k++) {
        const c = cells.get(ks[k])
        pos.push(c[0] / c[3], c[1] / c[3], c[2] / c[3])
        uv.push(p.uv[(i / 3 + k) * 2], p.uv[(i / 3 + k) * 2 + 1])
      }
    }
    if (pos.length / 9 <= target) return { ...p, pos, uv }
  }
  return p
}

// --- Public -------------------------------------------------------------------------------------------------------
const cache = new Map() // look string -> { promise, users }

async function dressedRig(look) {
  // Someone's own uploaded character replaces the whole figure; the ant takes its head.
  const own = await characterFor(look.eq)
  if (own?.glbUrl) {
    try {
      const { scene } = await new GLTFLoader().loadAsync(own.glbUrl)
      return { root: scene, handle: null }
    } catch {
      // The regular avatar, then.
    }
  }
  const root = await loadBaseCharacter()
  const kit = sdk()?.character
  let handle = null
  if (look.key && kit?.canDress?.(look.key)) handle = await kit.dress({ THREE, GLTFLoader, root, outfitKey: look.key }).catch(() => null)
  if (!handle && look.eq) {
    await attachEquippedAccessories(root, look.eq, { skinTextureUrl: skinUrlFor(look.eq) || undefined })
    applyProportions(root, look.pr ?? null)
  }
  return { root, handle }
}

async function build(str) {
  let look = {}
  try {
    look = JSON.parse(str || '{}') ?? {}
  } catch {
    // A broken look is the plain one.
  }
  const { root, handle } = await dressedRig(look)
  let pieces = cutHead(root)
  handle?.dispose?.()
  if (look.local !== undefined) pieces = [...pieces, ...localHair(look.local)]
  const { texture, skin, hair } = pack(pieces)
  const head = toGeometry(pieces)
  // The colony version: same texture, light accessories, merged with the body.
  const extras = pieces.filter((p) => !p.skin).length || 1
  const light = toGeometry(pieces.map((p) => decimate(p, p.skin ? 80 : FOLLOWER_HEAD_TRIS / extras)))
  const n = light.attributes.position.count
  const uvs = light.attributes.uv.array
  const parts = followerParts()
  at(light, NECK.x, NECK.y, NECK.z, null, HEAD_SCALE)
  const follower = assembleFollower([...parts.map((p) => ({ ...p, uvs: WHITE })), { geo: light, tint: 0 }])
  // Head uvs go in last, behind the body's.
  follower.attributes.uvs.array.set(uvs, (follower.attributes.position.count - n) * 2)
  follower.setAttribute('uv', follower.attributes.uvs)
  follower.deleteAttribute('uvs')
  at(head, 0, 0, 0, null, HEAD_SCALE)
  let pic = null
  try {
    pic = snapshot(head, { map: texture, yaw: -0.32, pitch: 0.12 })
  } catch (err) {
    console.warn('[look] portrait failed', err)
  }
  return { head, follower, texture, skin, hair, portrait: pic, dispose: () => [head, follower, texture].forEach((x) => x.dispose()) }
}

// Resolves to the look's parts; call release(str) when no longer worn.
export function acquireLook(str) {
  let e = cache.get(str)
  if (!e) {
    e = { users: 0, promise: build(str) }
    e.promise.catch((err) => {
      console.warn('[look] failed', err)
      cache.delete(str)
    })
    cache.set(str, e)
  }
  e.users++
  return e.promise
}
export function releaseLook(str) {
  const e = cache.get(str)
  if (!e || --e.users > 0) return
  cache.delete(str)
  e.promise.then((l) => l.dispose()).catch(() => {})
}
