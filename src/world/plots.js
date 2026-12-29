// The six home plots: mound, nest, eggs, the owner's sign and bought decoration. Geometry is rebuilt only
// when a level changes; everything between is matrices.
import { CanvasTexture, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, Quaternion, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, Euler } from 'three'
import { AREA, COARSE_POINTER, FONT_FAMILY } from '../config.js'
import { COSMETICS } from '../game/data.js'
import { fromPlot, xpNeed } from '../game/rules.js'
import { RAPIER, addFixed, removeCollider } from '../physics.js'
import { worldify, worldMaterial } from './materials.js'
import { PLOT_DECO, buildEgg, buildFarMound, buildMound, buildNest, decorations, moundSize } from './mound.js'

const EGGS = [[-0.55, 0.62, 0.25, 0.25, 0.1], [0.6, 0.6, 0.35, -0.2, 0.2], [0.05, 0.62, -0.6, 0.1, -0.25], [0.05, 1.25, 0.05, 0.15, 0.3]]
const DECO_AT = { x: -8.6, z: 8.4 }
const SIGN = { w: 384, h: 330, scale: 7.4 }

const m4 = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const v = new Vector3()
const s3 = new Vector3()
const easeOutBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2

export class Plots {
  constructor(scene) {
    this.root = new Group()
    scene.add(this.root)
    this.material = worldMaterial
    const nestGeo = buildNest()
    this.nests = new InstancedMesh(nestGeo, worldify(new MeshLambertMaterial({ vertexColors: true }), {}), AREA.plots.length)
    this.nests.castShadow = !COARSE_POINTER
    this.nests.receiveShadow = true
    this.nests.frustumCulled = false
    const eggGeo = buildEgg()
    this.spots = new InstancedBufferAttribute(new Float32Array(AREA.plots.length * EGGS.length * 4), 4)
    eggGeo.setAttribute('eggSpot', this.spots)
    const eggMat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 })
    eggMat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 eggSpot;\nvarying vec4 vSpot;\nvarying vec3 vEgg;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = eggSpot;\nvEgg = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSpot;\nvarying vec3 vEgg;').replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        { vec3 c = floor(vEgg * 3.4); vec3 f = fract(vEgg * 3.4) - 0.5;
          float h = fract(sin(dot(c, vec3(12.9, 78.2, 37.7))) * 43758.5);
          float d = length(f) ; diffuseColor.rgb = mix(diffuseColor.rgb, vSpot.rgb, vSpot.a * step(0.45, h) * (1.0 - smoothstep(0.24, 0.34, d))); }`,
      )
    }
    this.eggs = new InstancedMesh(eggGeo, eggMat, AREA.plots.length * EGGS.length)
    this.eggs.instanceMatrix.setUsage(DynamicDrawUsage)
    this.eggs.castShadow = !COARSE_POINTER
    this.eggs.frustumCulled = false
    this.root.add(this.nests, this.eggs)
    this.plots = AREA.plots.map((plot, i) => this.makePlot(plot, i))
    this.nests.instanceMatrix.needsUpdate = true
    this.active = true
  }

  // The yard is left or entered: hidden, and its solids out of the way.
  setActive(on) {
    this.active = on
    this.root.visible = on
    for (const p of this.plots) {
      p.solid.setEnabled(on)
      p.collider?.setEnabled(on)
    }
  }

  makePlot(plot, i) {
    const mound = fromPlot(plot, AREA.mound.x, AREA.mound.z)
    const nest = fromPlot(plot, AREA.nest.x, AREA.nest.z)
    const deco = fromPlot(plot, DECO_AT.x, DECO_AT.z)
    const mesh = new Mesh(undefined, this.material)
    mesh.position.set(mound.x, 0.04, mound.z)
    mesh.rotation.y = plot.yaw
    mesh.castShadow = !COARSE_POINTER
    mesh.receiveShadow = true
    mesh.visible = false
    const decoMesh = new Mesh(undefined, this.material)
    decoMesh.position.set(deco.x, 0.05, deco.z)
    decoMesh.rotation.y = plot.yaw
    decoMesh.castShadow = true
    decoMesh.visible = false
    const canvas = document.createElement('canvas')
    canvas.width = SIGN.w
    canvas.height = SIGN.h
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    const sign = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false }))
    sign.scale.set(SIGN.scale * (SIGN.w / SIGN.h), SIGN.scale, 1)
    sign.visible = false
    this.root.add(mesh, decoMesh, sign)
    q.setFromEuler(e.set(0, plot.yaw, 0))
    this.nests.setMatrixAt(i, m4.compose(v.set(nest.x, 0.05, nest.z), q, s3.setScalar(1)))
    const solid = addFixed(RAPIER.ColliderDesc.cylinder(0.5, 2.7), { x: nest.x, y: 0.5, z: nest.z })
    return {
      solid,
      i, plot, mound, nest, deco: decoMesh, mesh, sign, canvas, texture, level: 0, info: null, decoId: '', portrait: null,
      gulp: 0, gulpPower: 0, grow: 0, from: 1, pops: [], shake: 0, eggPop: 1, collider: null, seed: i * 13 + 5,
    }
  }

  // info = the public player info (or null for a free plot).
  set(i, info) {
    const p = this.plots[i]
    const level = info?.level ?? 0
    p.info = info
    p.mesh.visible = !!info
    p.sign.visible = !!info
    if (!info) {
      this.setDeco(p, 'none')
      this.setCrown(p, false)
      p.level = 0
      p.near?.dispose()
      p.far?.dispose()
      p.near = p.far = null
      p.portrait = null
      if (p.collider) removeCollider(p.collider)
      p.collider = null
    } else {
      if (level !== p.level && !p.pops.length) this.build(p, level)
      this.setDeco(p, info.wear?.deco ?? 'none')
      this.setCrown(p, !!info.feast)
      this.drawSign(p)
    }
    this.paintEggs(p)
  }

  build(p, level, without = 0) {
    p.level = level
    p.near?.dispose()
    p.far?.dispose()
    p.near = p.mesh.geometry = buildMound(level, p.seed, without)
    p.far = COARSE_POINTER && !without ? buildFarMound(level, p.seed) : null
    if (p.collider) removeCollider(p.collider)
    // Walkable: a low cone-ish hill the capsule can climb.
    const { r, h } = moundSize(level)
    const pts = []
    for (const [d, y] of [[1, -0.3], [0.86, 0.3], [0.62, 0.62], [0.3, 0.88], [0.001, 0.95]]) {
      for (let k = 0; k < 10; k++) pts.push(Math.cos((k / 10) * Math.PI * 2) * r * d, h * y, Math.sin((k / 10) * Math.PI * 2) * r * d)
    }
    p.collider = addFixed(RAPIER.ColliderDesc.convexHull(new Float32Array(pts)), { x: p.mound.x, y: 0, z: p.mound.z })
    p.collider.setEnabled(this.active !== false)
    p.sign.position.set(p.mound.x, h + 5.6 + (level >= 25 ? 9.5 : level >= 20 ? 6.5 : level >= 15 ? 5.5 : level >= 10 ? 1.2 : 0), p.mound.z)
  }

  // Whoever brought the Royal Feast home has a great crown over the nest.
  setCrown(p, on) {
    if (!on) {
      if (p.crown) p.crown.visible = false
      return
    }
    if (!p.crown) {
      p.crown = new Mesh((this.crownGeo ??= PLOT_DECO.crown()), this.material)
      this.root.add(p.crown)
    }
    p.crown.visible = true
    p.crown.position.set(p.mound.x, p.sign.position.y + 2.6, p.mound.z)
    p.crown.scale.setScalar(1.25)
  }

  setDeco(p, id) {
    if (p.decoId === id) return
    p.decoId = id
    p.deco.geometry?.dispose()
    p.deco.visible = !!PLOT_DECO[id]
    if (PLOT_DECO[id]) p.deco.geometry = PLOT_DECO[id]()
  }

  // Level-up show: the hill grows from its old size and the new pieces pop in one by one.
  levelUp(i, level) {
    const p = this.plots[i]
    const before = moundSize(Math.max(1, p.level || level - 1)).r / moundSize(level).r
    for (const pop of p.pops) this.dropPop(p, pop)
    p.pops = []
    this.build(p, level, level)
    p.from = before
    p.grow = 0.0001
    decorations(level, p.seed, level).forEach((geo, k) => {
      geo.computeBoundingBox()
      const c = geo.boundingBox.getCenter(new Vector3())
      c.y = geo.boundingBox.min.y
      geo.translate(-c.x, -c.y, -c.z)
      const mesh = new Mesh(geo, this.material)
      mesh.castShadow = true
      mesh.position.copy(c)
      mesh.scale.setScalar(0.001)
      p.mesh.add(mesh)
      p.pops.push({ mesh, t: -0.7 - Math.min(1.4, k * 0.12) })
    })
  }
  dropPop(p, pop) {
    p.mesh.remove(pop.mesh)
    pop.mesh.geometry.dispose()
  }

  gulp(i, power = 1) {
    const p = this.plots[i]
    p.gulp = 0.0001
    p.gulpPower = Math.min(1, power)
  }
  shakeEgg(i, seconds = 0.5) {
    this.plots[i].shake = seconds
  }
  hatchEgg(i) {
    const p = this.plots[i]
    p.shake = 0
    p.eggPop = 0 // the front egg is gone; a new one is laid
  }

  // --- Eggs ------------------------------------------------------------------------------------
  paintEggs(p) {
    const style = COSMETICS.egg.items[p.info?.wear?.egg] ?? COSMETICS.egg.items.plain
    const color = new Color(style.color)
    const spots = new Color(style.spots ?? '#000000')
    for (let k = 0; k < EGGS.length; k++) {
      const n = p.i * EGGS.length + k
      this.eggs.setColorAt(n, color)
      this.spots.setXYZW(n, spots.r, spots.g, spots.b, style.spots ? 1 : 0)
    }
    this.eggs.instanceColor.needsUpdate = true
    this.spots.needsUpdate = true
  }

  // --- Sign: portrait, name, level, XP bar on one billboard ------------------------------------------
  setPortrait(i, canvas) {
    this.plots[i].portrait = canvas
    if (this.plots[i].info) this.drawSign(this.plots[i])
  }
  redraw() {
    for (const p of this.plots) if (p.info) this.drawSign(p)
  }
  drawSign(p) {
    const g = p.canvas.getContext('2d')
    const { w, h } = SIGN
    g.clearRect(0, 0, w, h)
    if (p.portrait) g.drawImage(p.portrait, w / 2 - 95, 0, 190, 190)
    const text = (str, y, size, color) => {
      g.font = `700 ${size}px ${FONT_FAMILY}, "Arial Black", sans-serif`
      while (g.measureText(str).width > w - 24 && str.length > 4) str = `${str.slice(0, -2)}…`
      g.textAlign = 'center'
      g.lineJoin = 'round'
      g.lineWidth = size * 0.28
      g.strokeStyle = '#17131c'
      g.strokeText(str, w / 2, y)
      g.fillStyle = color
      g.fillText(str, w / 2, y)
    }
    text(p.info.name || 'Ant', 226, 42, '#ffffff')
    text(`Lv ${p.info.level}`, 268, 34, '#ffe45c')
    const need = xpNeed(p.info.level)
    const part = Number.isFinite(need) ? Math.min(1, p.info.xp / need) : 1
    const bw = 220
    const x = (w - bw) / 2
    g.fillStyle = '#17131c'
    g.beginPath()
    g.roundRect(x - 5, 282, bw + 10, 34, 17)
    g.fill()
    g.fillStyle = '#fffdf4'
    g.beginPath()
    g.roundRect(x, 287, bw, 24, 12)
    g.fill()
    g.fillStyle = '#62d63a'
    g.beginPath()
    g.roundRect(x, 287, Math.max(24, bw * part), 24, 12)
    g.fill()
    p.texture.needsUpdate = true
  }

  update(dt, t, camera) {
    if (!this.active) return
    let moved = false
    for (const p of this.plots) {
      if (p.info) {
        // Mound: gulp bounce and growth.
        let sx = 1
        let sy = 1
        if (p.gulp > 0) {
          p.gulp += dt
          const k = p.gulp / 0.55
          if (k >= 1) p.gulp = 0
          else {
            const b = Math.sin(k * Math.PI * 3) * (1 - k) * 0.16 * (0.5 + p.gulpPower)
            sy += b
            sx -= b * 0.55
          }
        }
        if (p.grow > 0) {
          p.grow += dt
          const k = Math.min(1, p.grow / 0.8)
          const g = p.from + (1 - p.from) * easeOutBack(k)
          sx *= g
          sy *= g
          if (k >= 1) p.grow = 0
        }
        p.mesh.scale.set(sx, sy, sx)
        if (p.crown?.visible) p.crown.rotation.y = t * 0.6
        if (p.pops.length) {
          let busy = false
          for (const pop of p.pops) {
            pop.t += dt
            const k = Math.min(1, pop.t / 0.4)
            pop.mesh.scale.setScalar(k <= 0 ? 0.001 : Math.max(0.001, easeOutBack(k)))
            if (pop.t > 0 && !pop.done) {
              pop.done = true
              this.onPop?.(p, pop.mesh)
            }
            if (k < 1) busy = true
          }
          if (!busy) {
            // Settle: everything back into one mesh.
            for (const pop of p.pops) this.dropPop(p, pop)
            p.pops = []
            this.build(p, p.info.level)
          }
        }
        // Signs shrink away when far, so the garden stays readable.
        const d = camera.position.distanceTo(p.sign.position)
        if (p.far) p.mesh.geometry = d > (p.mesh.geometry === p.far ? 38 : 42) ? p.far : p.near // a little slack, so it does not flicker
        p.sign.visible = d < 150 && d > 9
        p.sign.material.opacity = Math.min(1, (d - 9) / 5) // not in your face
        const k = SIGN.scale * Math.min(1.25, Math.max(0.55, d / 42))
        p.sign.scale.set(k * (SIGN.w / SIGN.h), k, 1)
      }
      if (p.shake > 0) p.shake -= dt
      if (p.eggPop < 1) p.eggPop = Math.min(1, p.eggPop + dt / 1.2)
      // Eggs lie still nearly always: written while they move, and once more when they come to rest.
      const busy = p.shake > 0 || p.eggPop < 1
      if (!busy && p.eggsRest) continue
      p.eggsRest = !busy
      moved = true
      for (let k = 0; k < EGGS.length; k++) {
        const [x, y, z, rx, rz] = EGGS[k]
        const at = fromPlot(p.plot, AREA.nest.x + x, AREA.nest.z + z)
        const shake = p.shake > 0 && k === 3 ? Math.sin(t * 55) * 0.22 : 0
        q.setFromEuler(e.set(rx, p.plot.yaw + k, rz + shake))
        const size = k === 3 ? (p.eggPop < 0.55 ? 0.0001 : easeOutBack((p.eggPop - 0.55) / 0.45)) : 1
        this.eggs.setMatrixAt(p.i * EGGS.length + k, m4.compose(v.set(at.x, y + 0.05, at.z), q, s3.setScalar(Math.max(0.0001, size))))
      }
    }
    if (moved) this.eggs.instanceMatrix.needsUpdate = true
  }
}
