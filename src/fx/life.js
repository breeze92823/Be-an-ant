// The living garden: butterflies between the flowers, a ladybird on its rounds, drifting pollen and leaves,
// and light beams over golden food.
import { AdditiveBlending, BufferAttribute, Color, CylinderGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Euler, Vector3 } from 'three'
import { AREA } from '../config.js'
import { uniforms, worldMaterial } from '../world/materials.js'
import { at, blade, cyl, merge, mulberry32, paint, smooth, sphere } from '../world/geo.js'

const m4 = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const v = new Vector3()
const s3 = new Vector3()

function butterflyGeometry() {
  const list = []
  const wing = []
  const add = (g, w) => {
    list.push(g)
    wing.push([g.attributes.position.count, w])
  }
  add(at(paint(smooth(sphere(0.09, 6, 5)), '#2a2230'), 0, 0, 0, null, [1, 1, 4.2]), 0)
  for (const s of [-1, 1]) {
    const up = blade(0.95, (t) => 0.42 * Math.sin(Math.min(1, 0.25 + t * 0.75) * Math.PI * 0.94) + 0.02, 0.02, 0.015, 4)
    paint(up, (x, y, z, nx, ny, nz, out) => out.setScalar(y > 0.8 ? 0.25 : 1))
    add(at(at(up, 0, 0, 0, [Math.PI / 2, 0, 0]), s * 0.05, 0.02, 0, [0, s * 1.15, 0]), s)
    const low = blade(0.7, (t) => 0.33 * Math.sin(Math.min(1, 0.25 + t * 0.75) * Math.PI * 0.94) + 0.02, 0.02, 0.015, 3)
    paint(low, (x, y, z, nx, ny, nz, out) => out.setScalar(y > 0.55 ? 0.4 : 0.85))
    add(at(at(low, 0, 0, 0, [Math.PI / 2, 0, 0]), s * 0.05, 0, -0.1, [0, s * 2.15, 0]), s)
  }
  const n = wing.reduce((a, [c]) => a + c, 0)
  const w = new Float32Array(n)
  let o = 0
  for (const [c, k] of wing) {
    w.fill(k, o, o + c)
    o += c
  }
  const g = merge(list)
  g.deleteAttribute('sway')
  g.setAttribute('wing', new BufferAttribute(w, 1))
  return g
}

function ladybird() {
  const list = []
  const shell = smooth(sphere(0.6, 16, 10))
  paint(shell, (x, y, z, nx, ny, nz, out) => {
    out.set('#ee2a35')
    if (Math.abs(x) < 0.045 || z > 0.42) out.set('#201a24')
    for (const [a, b] of [[0.28, 0.12], [0.3, -0.26], [0.14, -0.1]]) if (Math.hypot(Math.abs(x) - a, z - b) < 0.12) out.set('#201a24')
  })
  list.push(at(shell, 0, 0.3, 0, null, [1, 0.8, 1.15]), at(paint(smooth(sphere(0.27, 10, 7)), '#201a24'), 0, 0.3, 0.72))
  for (const s of [-1, 1]) {
    list.push(at(paint(sphere(0.08, 6, 5), '#ffffff'), s * 0.13, 0.42, 0.88))
    for (const z of [-0.35, 0, 0.35]) list.push(at(paint(cyl(0.045, 0.03, 0.5, 5), '#201a24'), s * 0.62, 0.15, z, [0, 0, s * 0.9]))
  }
  return merge(list)
}

// What drifts through the air of each kind of zone: [colour, shape, size, fall].
const AIR = { day: ['#fff7c9', 'dot', 0.2, 0.12], sunset: ['#ffd8a0', 'dot', 0.22, 0.1], cave: ['#7fffe0', 'dot', 0.26, 0.2], pond: ['#eaffff', 'ring', 0.3, 0.5], blossom: ['#ffb7da', 'petal', 0.45, -1.1], shed: ['#ffe9b8', 'dot', 0.16, 0.06], indoor: ['#fff3d0', 'dot', 0.16, 0.05], basement: ['#dff4ff', 'ring', 0.4, 0.9], moon: ['#cfd8ff', 'dot', 0.18, 0.05], kitchen: ['#fff3d0', 'puff', 0.4, 0.6], ice: ['#ffffff', 'dot', 0.24, -0.9] }

export function createLife(scene, fx) {
  const rand = mulberry32(77)
  const flowers = AREA.props.filter((p) => p.kind === 'flower')
  const N = 9
  const geo = butterflyGeometry()
  const colors = ['#ff8a3d', '#6fc3ff', '#ffe04a', '#ff7ac6', '#ffffff', '#a98bff']
  const phase = new InstancedBufferAttribute(new Float32Array(N).map(() => rand() * 6), 1)
  geo.setAttribute('phase', phase)
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uniforms.uTime
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float wing;\nattribute float phase;\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      if (wing != 0.0) { float a = (0.25 + 0.95 * abs(sin(uTime * 9.0 + phase))) * wing; float x = transformed.x; transformed.x = x * cos(a); transformed.y += abs(x) * sin(abs(a)); }`,
    )
  }
  const flock = new InstancedMesh(geo, mat, N)
  flock.frustumCulled = false
  for (let i = 0; i < N; i++) flock.setColorAt(i, new Color(colors[i % colors.length]))
  scene.add(flock)
  const flies = Array.from({ length: N }, (_, i) => {
    const f = flowers[i % flowers.length]
    return { x: f.x, y: 13, z: f.z, from: f, to: flowers[(i * 5 + 3) % flowers.length], t: rand(), speed: 0.05 + rand() * 0.05, rest: 0, yaw: 0, seed: rand() * 9 }
  })
  const bug = new Mesh(ladybird(), worldMaterial)
  bug.castShadow = true
  scene.add(bug)
  const route = [[-14, 24], [12, 27], [26, 14], [18, -6], [-8, -10], [-26, 2]]
  let leg = 0

  // Beams over golden food.
  const beamGeo = new CylinderGeometry(1, 1.35, 26, 18, 1, true)
  beamGeo.translate(0, 13, 0)
  const col = new Float32Array(beamGeo.attributes.position.count * 3)
  for (let i = 0; i < beamGeo.attributes.position.count; i++) {
    const k = 1 - beamGeo.attributes.position.getY(i) / 26
    col.set([0.95 * k, 0.6 * k, 0.12 * k], i * 3)
  }
  beamGeo.setAttribute('color', new BufferAttribute(col, 3))
  const beamMat = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false })
  const beams = Array.from({ length: 3 }, () => {
    const m = new Mesh(beamGeo, beamMat)
    m.visible = false
    scene.add(m)
    return m
  })
  let flash = null // { x, z, t }: the hatch beam uses the last one

  // The weather knob: what falls around the player. rate per s, then one particle's look.
  const WEATHER = {
    snow: [70, () => ({ vy: -2.6, size: 0.3 + Math.random() * 0.25, life: 5, color: '#ffffff', shape: 'dot', wave: 1.2, drag: 0 })],
    rain: [110, () => ({ vy: -24, size: 0.34, life: 0.62, color: '#a9d8ff', shape: 'disc', drag: 0 })],
    leaves: [16, () => ({ vy: -2, vx: 1.6, size: 0.8, life: 7, color: ['#e07b2a', '#d8b02e', '#c4472b'][(Math.random() * 3) | 0], shape: 'leaf', spin: 2, wave: 2, drag: 0 })],
    confetti: [45, () => ({ vy: -3.4, size: 0.4, life: 4.4, color: ['#ff4b5c', '#ffd23f', '#3d9bff', '#7be04a', '#ff7ac6'][(Math.random() * 5) | 0], shape: 'paper', spin: 7, wave: 1.4, drag: 0 })],
    petals: [26, () => ({ vy: -1.8, vx: 1, size: 0.5, life: 7, color: Math.random() < 0.5 ? '#ffb7da' : '#ff8fc7', shape: 'petal', spin: 2, wave: 1.8, drag: 0 })],
    embers: [30, () => ({ y: 0.3, vy: 2.4, size: 0.3, life: 3.4, color: '#ff8a2e', shape: 'dot', wave: 1.4, drag: 0, glow: 1.8 })],
  }
  let weather = null
  let fall = 0

  let next = 0
  let yard = true
  let air = AIR.day
  return {
    setArea(area) {
      yard = area.plots.length > 0
      air = AIR[area.look.mood] ?? AIR.day
      flock.visible = yard
      bug.visible = yard
    },
    setWeather(name) {
      weather = WEATHER[name] ?? null
    },
    flash(x, z, y = 0) {
      flash = { x, y, z, t: 0 }
    },
    // golden = food items that are gold; p = the player's position
    update(dt, t, p, golden) {
      if (yard) for (let i = 0; i < N; i++) {
        const f = flies[i]
        if (f.rest > 0) f.rest -= dt
        else f.t += dt * f.speed
        if (f.t >= 1) {
          f.t = 0
          f.rest = 1.5 + rand() * 4
          f.from = f.to
          f.to = flowers[Math.floor(rand() * flowers.length)]
        }
        const u = f.t * f.t * (3 - 2 * f.t)
        const fly = Math.sin(f.t * Math.PI)
        const x = f.from.x + (f.to.x - f.from.x) * u + Math.sin(t * 1.3 + f.seed) * 4 * fly
        const z = f.from.z + (f.to.z - f.from.z) * u + Math.cos(t * 1.1 + f.seed * 2) * 4 * fly
        const y = 13.4 * (f.from.s + (f.to.s - f.from.s) * u) - fly * 7 + Math.sin(t * 4 + f.seed) * 0.7 * fly
        const dx = x - f.x
        const dz = z - f.z
        if (Math.hypot(dx, dz) > 0.003) f.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - f.yaw), Math.cos(Math.atan2(dx, dz) - f.yaw)) * Math.min(1, dt * 5)
        f.x = x
        f.z = z
        flock.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromEuler(e.set(-0.25 * fly, f.yaw, 0, 'YXZ')), s3.setScalar(1.35)))
      }
      flock.instanceMatrix.needsUpdate = true

      const a = route[Math.floor(leg) % route.length]
      const b = route[(Math.floor(leg) + 1) % route.length]
      const u = leg % 1
      leg += (dt * 1.5) / Math.hypot(b[0] - a[0], b[1] - a[1])
      bug.position.set(a[0] + (b[0] - a[0]) * u, 0.02 + Math.abs(Math.sin(t * 9)) * 0.04, a[1] + (b[1] - a[1]) * u)
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1])
      bug.rotation.set(0, yaw + Math.sin(t * 4) * 0.08, Math.sin(t * 9) * 0.05)

      let k = 0
      beamMat.opacity = 0.2 + Math.sin(t * 3) * 0.05
      for (const g of golden) {
        if (k >= 2) break
        const m = beams[k++]
        m.visible = true
        m.position.set(g.x, g.y ?? 0, g.z)
        m.scale.set(0.5 + g.size * 0.3, 1, 0.5 + g.size * 0.3)
        if (Math.random() < dt * 7 * fx.scale) fx.one({ x: g.x + (Math.random() - 0.5) * g.size * 2, y: 0.5 + Math.random() * g.size * 1.5, z: g.z + (Math.random() - 0.5) * g.size * 2, vy: 1.2, size: 0.5, life: 0.9, color: '#ffe27a', shape: 'star', spin: 2, drag: 0.5, glow: 1.4 })
      }
      for (; k < 2; k++) beams[k].visible = false
      const f = beams[2]
      f.visible = !!flash
      if (flash) {
        flash.t += dt
        const w = flash.t / 0.8
        beamMat.opacity = Math.max(beamMat.opacity, 0.45 * (1 - w))
        f.position.set(flash.x, flash.y ?? 0, flash.z)
        f.scale.set(1.6 * (1 - w) + 0.2, 1, 1.6 * (1 - w) + 0.2)
        if (w >= 1) flash = null
      }

      if (weather) {
        fall = Math.min(6, fall + dt * weather[0] * fx.scale)
        for (; fall >= 1; fall--) {
          const a = Math.random() * 6.283
          const d = Math.sqrt(Math.random()) * 26
          fx.one({ x: p.x + Math.cos(a) * d, y: 13 + Math.random() * 3, z: p.z + Math.sin(a) * d, floor: 0.02, ...weather[1]() })
        }
      }

      // Pollen and a loose leaf now and then, around the player.
      next -= dt * fx.scale
      if (next <= 0) {
        next = 0.22
        const ang = Math.random() * 6.283
        const d = 5 + Math.random() * 18
        const leafy = yard && Math.random() < 0.14
        fx.one({
          x: p.x + Math.cos(ang) * d, y: leafy ? 9 + Math.random() * 6 : 1 + Math.random() * 7, z: p.z + Math.sin(ang) * d,
          vx: 0.8, vy: leafy ? -1.2 : air[3], vz: 0.4, size: leafy ? 0.75 : air[2] * (0.8 + Math.random() * 0.7), life: leafy ? 7 : 5,
          color: leafy ? (Math.random() < 0.5 ? '#a6dc45' : '#e0b43c') : air[0], shape: leafy ? 'leaf' : air[1], drag: 0.02, spin: leafy ? 1.6 : 0, wave: leafy ? 1.6 : 0.5,
        })
      }
    },
  }
}
