// All particles in one draw call: a fixed pool of points with a small shape atlas. burst() reuses the
// oldest when full; nothing is allocated while playing.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, Points, ShaderMaterial, UniformsLib, UniformsUtils } from 'three'

const MAX = 720
export const SHAPE = { dot: 0, disc: 1, star: 2, leaf: 3, petal: 4, paper: 5, ring: 6, puff: 7 }

function atlas() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')
  const cell = (i, draw) => {
    g.save()
    g.translate((i % 4) * 64 + 32, Math.floor(i / 4) * 64 + 32)
    g.fillStyle = g.strokeStyle = '#fff'
    draw()
    g.restore()
  }
  const soft = (stops) => {
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 30)
    for (const [o, a] of stops) r.addColorStop(o, `rgba(255,255,255,${a})`)
    g.fillStyle = r
    g.fillRect(-31, -31, 62, 62)
  }
  cell(0, () => soft([[0, 1], [0.25, 0.75], [1, 0]]))
  cell(1, () => (g.beginPath(), g.arc(0, 0, 25, 0, 7), g.fill()))
  cell(2, () => {
    g.beginPath()
    for (let i = 0; i < 8; i++) g.lineTo(Math.cos((i / 4) * Math.PI) * (i % 2 ? 9 : 29), Math.sin((i / 4) * Math.PI) * (i % 2 ? 9 : 29))
    g.fill()
  })
  cell(3, () => (g.beginPath(), g.moveTo(-27, 0), g.quadraticCurveTo(0, -19, 27, 0), g.quadraticCurveTo(0, 19, -27, 0), g.fill()))
  cell(4, () => (g.beginPath(), g.ellipse(0, 0, 26, 14, 0, 0, 7), g.fill()))
  cell(5, () => g.fillRect(-20, -13, 40, 26))
  cell(6, () => ((g.lineWidth = 7), g.beginPath(), g.arc(0, 0, 24, 0, 7), g.stroke()))
  cell(7, () => soft([[0, 0.7], [0.55, 0.5], [1, 0]]))
  return new CanvasTexture(c)
}

const c = new Color()
export class Particles {
  constructor(scene) {
    this.scale = 1
    const n = MAX
    this.p = new Float32Array(n * 3)
    this.v = new Float32Array(n * 3)
    this.life = new Float32Array(n)
    this.span = new Float32Array(n).fill(1)
    this.grav = new Float32Array(n)
    this.drag = new Float32Array(n)
    this.spin = new Float32Array(n)
    this.size0 = new Float32Array(n)
    this.floor = new Float32Array(n)
    this.wave = new Float32Array(n)
    this.next = 0
    this.alive = 0
    const geo = new BufferGeometry()
    this.aPos = new BufferAttribute(this.p, 3).setUsage(DynamicDrawUsage)
    this.aCol = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage)
    this.aData = new BufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage) // size, alpha, shape, turn
    geo.setAttribute('position', this.aPos)
    geo.setAttribute('color', this.aCol)
    geo.setAttribute('data', this.aData)
    this.mat = new ShaderMaterial({
      uniforms: UniformsUtils.merge([UniformsLib.fog, { uMap: { value: null }, uHeight: { value: 800 } }]),
      vertexShader: /* glsl */ `
        attribute vec3 color;
        attribute vec4 data;
        uniform float uHeight;
        varying vec3 vColor;
        varying vec3 vData;
        void main() {
          vColor = color;
          vData = data.yzw;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = data.y > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = min(240.0, data.x * uHeight * projectionMatrix[1][1] * 0.5 / -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying vec3 vData;
        void main() {
          float c = cos(vData.z), s = sin(vData.z);
          vec2 p = gl_PointCoord - 0.5;
          p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
          if (max(abs(p.x), abs(p.y)) > 0.5) discard;
          float i = floor(vData.y + 0.5);
          vec2 uv = (vec2(mod(i, 4.0), floor(i / 4.0)) + p + 0.5) / vec2(4.0, 2.0);
          float a = texture2D(uMap, vec2(uv.x, 1.0 - uv.y)).a * vData.x;
          if (a < 0.02) discard;
          gl_FragColor = vec4(vColor, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    })
    this.mat.uniforms.uMap.value = atlas()
    this.points = new Points(geo, this.mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
    scene.add(this.points)
  }

  resize(pixelHeight) {
    this.mat.uniforms.uHeight.value = pixelHeight
  }

  // One particle. o: { x, y, z, vx, vy, vz, size, life, color, shape, gravity, drag, spin, floor, wave }
  one(o) {
    const i = this.next
    this.next = (this.next + 1) % MAX
    const k = i * 3
    this.p[k] = o.x
    this.p[k + 1] = o.y
    this.p[k + 2] = o.z
    this.v[k] = o.vx ?? 0
    this.v[k + 1] = o.vy ?? 0
    this.v[k + 2] = o.vz ?? 0
    this.life[i] = this.span[i] = o.life ?? 0.7
    this.grav[i] = o.gravity ?? 0
    this.drag[i] = o.drag ?? 1.5
    this.spin[i] = o.spin ?? 0
    this.size0[i] = o.size ?? 0.4
    this.floor[i] = o.floor ?? 0.05
    this.wave[i] = o.wave ?? 0
    c.set(o.color ?? '#ffffff')
    if (o.glow) c.multiplyScalar(o.glow)
    this.aCol.setXYZ(i, c.r, c.g, c.b)
    this.aData.setXYZW(i, this.size0[i], 1, SHAPE[o.shape] ?? 0, Math.random() * 6.28)
    this.dirtyColor = true
  }
  // Many at once: n, speed, up, spread (m around the point), colors [..]
  burst({ x, y, z, n = 10, speed = 5, up = 4, spread = 0.3, colors = ['#ffffff'], ...o }) {
    const count = Math.max(1, Math.round(n * this.scale))
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283
      const r = Math.random()
      const s = speed * (0.35 + 0.65 * Math.random())
      this.one({
        ...o,
        x: x + Math.cos(a) * spread * r,
        y: y + (Math.random() - 0.3) * spread * 0.6,
        z: z + Math.sin(a) * spread * r,
        vx: Math.cos(a) * s,
        vy: up * (0.5 + 0.7 * Math.random()),
        vz: Math.sin(a) * s,
        size: (o.size ?? 0.4) * (0.65 + 0.7 * Math.random()),
        life: (o.life ?? 0.7) * (0.7 + 0.6 * Math.random()),
        color: colors[(Math.random() * colors.length) | 0],
        spin: (o.spin ?? 0) * (Math.random() - 0.5) * 2,
      })
    }
  }

  update(dt, t) {
    const { p, v, life } = this
    const d = this.aData.array
    let any = false
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) continue
      any = true
      life[i] -= dt
      const k = i * 3
      const q = i * 4
      if (life[i] <= 0) {
        d[q + 1] = 0
        continue
      }
      const f = Math.max(0, 1 - this.drag[i] * dt)
      v[k] *= f
      v[k + 1] = v[k + 1] * f - this.grav[i] * dt
      v[k + 2] *= f
      p[k] += (v[k] + (this.wave[i] ? Math.sin(t * 2.3 + i) * this.wave[i] : 0)) * dt
      p[k + 1] += v[k + 1] * dt
      p[k + 2] += (v[k + 2] + (this.wave[i] ? Math.cos(t * 1.9 + i * 2) * this.wave[i] : 0)) * dt
      if (p[k + 1] < this.floor[i] && v[k + 1] < 0) {
        p[k + 1] = this.floor[i]
        v[k + 1] *= -0.3
        v[k] *= 0.6
        v[k + 2] *= 0.6
      }
      const u = life[i] / this.span[i]
      d[q] = this.size0[i] * (u > 0.85 ? (1 - u) / 0.15 * 0.6 + 0.4 : 0.35 + 0.65 * Math.min(1, u * 1.6))
      d[q + 1] = Math.min(1, u * 2.6)
      d[q + 3] += this.spin[i] * dt
    }
    this.points.visible = any
    if (any) {
      this.aPos.needsUpdate = true
      this.aData.needsUpdate = true
      if (this.dirtyColor) this.aCol.needsUpdate = true
      this.dirtyColor = false
    }
  }
}
