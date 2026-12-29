// Draws every colony: detailed ants near the camera (one instanced mesh per look), simple ones further away
// (one instanced mesh for everybody) and soft contact shadows (one more), however many ants there are.
import { BufferAttribute, CanvasTexture, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, MultiplyBlending, PlaneGeometry } from 'three'
import { bodyColors, farMaterial, followerMaterial } from './materials.js'
import { FOLLOWER_SCALE, buildFarBody } from './model.js'
import { MAX_ANTS } from './colony.js'
import { buildSpecial, lookOf, specialMaterial } from './special.js'
import { COARSE_POINTER } from '../config.js'

const FAR_MAX = 600
const SHADOW_MAX = 760
const BLOBS = 110
const SPECIAL_MAX = COARSE_POINTER ? 36 : 110

function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31)
  r.addColorStop(0, 'rgb(92,92,100)')
  r.addColorStop(0.55, 'rgb(160,160,168)')
  r.addColorStop(1, 'rgb(255,255,255)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

// Row-major yaw + uniform scale into an instance matrix array.
function put(arr, i, x, y, z, yaw, s, sy = s) {
  const o = i * 16
  const c = Math.cos(yaw)
  const n = Math.sin(yaw)
  arr[o] = c * s
  arr[o + 1] = 0
  arr[o + 2] = -n * s
  arr[o + 3] = 0
  arr[o + 4] = 0
  arr[o + 5] = sy
  arr[o + 6] = 0
  arr[o + 7] = 0
  arr[o + 8] = n * s
  arr[o + 9] = 0
  arr[o + 10] = c * s
  arr[o + 11] = 0
  arr[o + 12] = x
  arr[o + 13] = y
  arr[o + 14] = z
  arr[o + 15] = 1
}
function instanced(geo, mat, max, extra = {}) {
  const g = geo.clone()
  for (const [name, size] of Object.entries(extra)) {
    const a = new InstancedBufferAttribute(new Float32Array(max * size), size)
    a.setUsage(DynamicDrawUsage)
    g.setAttribute(name, a)
  }
  const m = new InstancedMesh(g, mat, max)
  m.instanceMatrix.setUsage(DynamicDrawUsage)
  m.frustumCulled = false
  m.count = 0
  return m
}
function flush(mesh, n, names) {
  mesh.count = n
  mesh.visible = n > 0
  if (!n) return
  mesh.instanceMatrix.clearUpdateRanges()
  mesh.instanceMatrix.addUpdateRange(0, n * 16)
  mesh.instanceMatrix.needsUpdate = true
  for (const name of names) {
    const a = mesh.geometry.attributes[name]
    a.clearUpdateRanges()
    a.addUpdateRange(0, n * a.itemSize)
    a.needsUpdate = true
  }
}

export class Swarm {
  constructor(scene) {
    this.scene = scene
    this.near = 30
    this.owners = new Set()
    this.far = instanced(buildFarBody(), farMaterial(), FAR_MAX, { anim: 2, cBody: 3, cSkin: 3, cHair: 3 })
    const quad = new PlaneGeometry(1, 1)
    quad.rotateX(-Math.PI / 2)
    quad.setAttribute('color', new BufferAttribute(new Float32Array(12).fill(1), 3))
    this.shadows = instanced(quad, new MeshBasicMaterial({ map: shadowTexture(), blending: MultiplyBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }), SHADOW_MAX)
    this.shadows.renderOrder = 1
    // Every special ant of everybody: one draw call.
    this.special = instanced(buildSpecial(), specialMaterial(), SPECIAL_MAX, { anim: 2, anim2: 2, wears: 4, cA: 3, cB: 3, cC: 3 })
    scene.add(this.far, this.shadows, this.special)
    this.drawn = 0
    this.nb = 0 // blobs asked for this frame
    this.frustum = new Frustum()
    this.matrix = new Matrix4()
  }

  // owner = { colony, hero: { x, y, z }, look, body }
  add(owner) {
    this.owners.add(owner)
  }
  remove(owner) {
    this.owners.delete(owner)
    this.dropMesh(owner)
  }
  dropMesh(owner) {
    if (!owner.mesh) return
    this.scene.remove(owner.mesh)
    owner.mesh.geometry.dispose()
    owner.mesh.material.dispose()
    owner.mesh.dispose()
    owner.mesh = null
  }
  // A new look or body colour.
  dress(owner, look, bodyId) {
    owner.colors = bodyColors(bodyId)
    if (owner.look !== look) {
      this.dropMesh(owner)
      owner.look = look
      if (look) {
        owner.mesh = instanced(look.follower, followerMaterial(look.texture), MAX_ANTS, { anim: 2 })
        this.scene.add(owner.mesh)
      }
    }
    if (owner.mesh) {
      const u = owner.mesh.material.userData
      u.uA.value.copy(owner.colors.a)
      u.uB.value.copy(owner.colors.b)
      u.uShine.value = owner.colors.shine
    }
  }

  // A contact shadow for something else (food on phones); call before update().
  blob(x, z, size, y = 0) {
    if (this.nb < BLOBS) put(this.shadows.instanceMatrix.array, this.nb++, x, y + 0.07, z, 0, size, 1)
  }

  // Where the camera looks this frame; call before sees() and update().
  look(camera) {
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  }
  // Is a ball of radius r at (x, y, z) in the picture? (The far plane is left out: nothing is that far.)
  sees(x, y, z, r) {
    const p = this.frustum.planes
    for (let i = 0; i < 6; i++) {
      if (i === 4) continue
      const { normal: n, constant } = p[i]
      if (n.x * x + n.y * y + n.z * z + constant < -r) return false
    }
    return true
  }

  update(camera) {
    const cx = camera.position.x
    const cz = camera.position.z
    const near2 = this.near ** 2
    const far = this.far
    const fm = far.instanceMatrix.array
    const { anim: fa, cBody, cSkin, cHair } = far.geometry.attributes
    const sm = this.shadows.instanceMatrix.array
    let nf = 0
    let ns = this.nb
    let np = 0
    const pm = this.special.instanceMatrix.array
    const pa = this.special.geometry.attributes
    this.nb = 0
    this.drawn = 0
    for (const o of this.owners) {
      const c = o.colony
      let nn = 0
      const mesh = o.mesh
      if (o.seen === false) {
        this.drawn += c.count + c.special.length
        if (mesh) flush(mesh, 0, [])
        continue
      }
      const m = mesh?.instanceMatrix.array
      const an = mesh?.geometry.attributes.anim.array
      for (let i = 0; i < c.count; i++) {
        const dx = c.x[i] - cx
        const dz = c.z[i] - cz
        this.drawn++
        if (!this.sees(c.x[i], c.y[i] + 0.7, c.z[i], 1.8)) continue
        const d2 = dx * dx + dz * dz
        const s = FOLLOWER_SCALE * (0.94 + c.seed[i] * 0.12)
        if (mesh && d2 < near2) {
          put(m, nn, c.x[i], c.y[i], c.z[i], c.yaw[i], s)
          an[nn * 2] = c.phase[i]
          an[nn * 2 + 1] = c.amp[i]
          nn++
        } else if (nf < FAR_MAX) {
          put(fm, nf, c.x[i], c.y[i], c.z[i], c.yaw[i], s)
          fa.array[nf * 2] = c.phase[i]
          fa.array[nf * 2 + 1] = c.amp[i]
          const { a } = o.colors
          cBody.setXYZ(nf, a.r, a.g, a.b)
          if (o.look) {
            cSkin.setXYZ(nf, o.look.skin.r, o.look.skin.g, o.look.skin.b)
            cHair.setXYZ(nf, o.look.hair.r, o.look.hair.g, o.look.hair.b)
          } else {
            cSkin.setXYZ(nf, 0.8, 0.6, 0.45)
            cHair.setXYZ(nf, 0.3, 0.2, 0.15)
          }
          nf++
        }
        if (ns < SHADOW_MAX && d2 < 3600) put(sm, ns++, c.x[i], (c.hop[i] < 1 ? 0 : c.y[i]) + 0.075, c.z[i], c.yaw[i], 1.75 * s, 1)
      }
      for (const sp of c.special) {
        const i = sp.i
        this.drawn++
        const look = lookOf(sp.k)
        const s = FOLLOWER_SCALE * 1.12 * look.size * (1 + sp.s * 0.06) * c.crown
        if (np >= SPECIAL_MAX || !this.sees(c.x[i], c.y[i] + s, c.z[i], 3.5 * s)) continue
        put(pm, np, c.x[i], c.y[i] + Math.abs(Math.sin(c.phase[i] * 0.5)) * 0.12 * c.amp[i], c.z[i], c.yaw[i], s)
        pa.anim.setXY(np, c.phase[i], c.amp[i])
        // Standing still they sway, each at its own beat.
        pa.anim2.setXY(np, look.glow ? 1 : 0, (c.time ?? 0) + c.seed[i] * 7)
        pa.wears.setXYZW(np, ...look.wears)
        pa.cA.setXYZ(np, look.a.r, look.a.g, look.a.b)
        pa.cB.setXYZ(np, look.b.r, look.b.g, look.b.b)
        pa.cC.setXYZ(np, look.c.r, look.c.g, look.c.b)
        np++
        if (ns < SHADOW_MAX) put(sm, ns++, c.x[i], c.y[i] + 0.075, c.z[i], c.yaw[i], 2.3 * s, 1)
      }
      if (ns < SHADOW_MAX) put(sm, ns++, o.hero.x, 0.075 + (o.hero.ground ?? 0), o.hero.z, o.hero.yaw, 3.1, 1)
      if (mesh) flush(mesh, nn, ['anim'])
    }
    flush(far, nf, ['anim', 'cBody', 'cSkin', 'cHair'])
    // The newborn of a hatching film: bigger, with a jump and a turn.
    const g = this.guest
    if (g && np < SPECIAL_MAX) {
      const hop = Math.abs(Math.sin(Math.min(1, g.t / 0.55) * Math.PI)) * 2.4 + (g.t > 0.7 ? Math.abs(Math.sin(g.t * 7)) * 0.35 : 0)
      put(pm, np, g.x, g.y + hop, g.z, g.yaw + (g.t < 0.55 ? (1 - g.t / 0.55) * 6.28 : Math.sin(g.t * 3) * 0.25), 1.35 * g.look.size)
      pa.anim.setXY(np, g.t * 12, g.t < 0.6 ? 1 : 0.25)
      pa.anim2.setXY(np, g.look.glow ? 1 : 0, g.t)
      pa.wears.setXYZW(np, ...g.look.wears)
      pa.cA.setXYZ(np, g.look.a.r, g.look.a.g, g.look.a.b)
      pa.cB.setXYZ(np, g.look.b.r, g.look.b.g, g.look.b.b)
      pa.cC.setXYZ(np, g.look.c.r, g.look.c.g, g.look.c.b)
      np++
    }
    flush(this.special, np, ['anim', 'anim2', 'wears', 'cA', 'cB', 'cC'])
    flush(this.shadows, ns, [])
  }
}
