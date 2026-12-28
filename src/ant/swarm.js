// Draws every colony: detailed ants near the camera (one instanced mesh per look), simple ones further away
// (one instanced mesh for everybody) and soft contact shadows (one more), however many ants there are.
import { BufferAttribute, CanvasTexture, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshBasicMaterial, MultiplyBlending, PlaneGeometry } from 'three'
import { bodyColors, farMaterial, followerMaterial } from './materials.js'
import { FOLLOWER_SCALE, buildFarBody } from './model.js'
import { MAX_ANTS } from './colony.js'

const FAR_MAX = 600
const SHADOW_MAX = 760
const BLOBS = 110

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
    scene.add(this.far, this.shadows)
    this.drawn = 0
    this.nb = 0 // blobs asked for this frame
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
  blob(x, z, size) {
    if (this.nb < BLOBS) put(this.shadows.instanceMatrix.array, this.nb++, x, 0.07, z, 0, size, 1)
  }

  update(camera) {
    const cx = camera.position.x
    const cz = camera.position.z
    const e = camera.matrixWorld.elements
    const fx = -e[8]
    const fz = -e[10]
    const near2 = this.near ** 2
    const far = this.far
    const fm = far.instanceMatrix.array
    const { anim: fa, cBody, cSkin, cHair } = far.geometry.attributes
    const sm = this.shadows.instanceMatrix.array
    let nf = 0
    let ns = this.nb
    this.nb = 0
    this.drawn = 0
    for (const o of this.owners) {
      const c = o.colony
      let nn = 0
      const mesh = o.mesh
      const m = mesh?.instanceMatrix.array
      const an = mesh?.geometry.attributes.anim.array
      for (let i = 0; i < c.count; i++) {
        const dx = c.x[i] - cx
        const dz = c.z[i] - cz
        this.drawn++
        if (dx * fx + dz * fz < -3) continue // behind the camera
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
        if (ns < SHADOW_MAX && d2 < 3600) put(sm, ns++, c.x[i], Math.max(0.075, c.y[i] - (c.hop[i] < 1 ? c.y[i] : 0) + 0.075), c.z[i], c.yaw[i], 1.75 * s, 1)
      }
      if (ns < SHADOW_MAX) put(sm, ns++, o.hero.x, 0.075 + (o.hero.ground ?? 0), o.hero.z, o.hero.yaw, 3.1, 1)
      if (mesh) flush(mesh, nn, ['anim'])
    }
    flush(far, nf, ['anim', 'cBody', 'cSkin', 'cHair'])
    flush(this.shadows, ns, [])
  }
}
