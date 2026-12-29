// Text attached to things in the world: small HTML elements moved with transforms. Pooled; hidden ones cost
// nothing. Positions are written every frame, contents only when they change.
import { Vector3 } from 'three'

const v = new Vector3()
export class Labels {
  constructor() {
    this.root = document.createElement('div')
    this.root.className = 'labels'
    document.body.append(this.root)
    this.list = new Set()
    this.w = window.innerWidth
    this.h = window.innerHeight
    window.addEventListener('resize', () => {
      this.w = window.innerWidth
      this.h = window.innerHeight
    })
  }
  // A label: set x, y, z, on, near (full size up to), far (gone from).
  make(cls, html = '') {
    const el = document.createElement('div')
    el.className = `label ${cls}`
    el.innerHTML = html
    el.style.display = 'none'
    this.root.append(el)
    const l = { el, x: 0, y: 0, z: 0, on: false, near: 10, far: 40, min: 0.62, shown: false, shake: 0 }
    this.list.add(l)
    return l
  }
  drop(l) {
    l.el.remove()
    this.list.delete(l)
  }
  // Never two on top of each other, and six at most: the nearest win, the others fade. The prompt and players' names
  // (no rank) always stay and are kept clear.
  sort(t) {
    if (t < (this.sortAt ?? 0)) return
    this.sortAt = t + 0.12
    const shown = [...this.list].filter((l) => l.shown)
    for (const l of shown) if (!(l.sizedAt > t - 1.5)) {
      l.sizedAt = t + Math.random()
      l.bw = l.el.offsetWidth
      l.bh = l.el.offsetHeight
    }
    shown.sort((a, b) => (a.rank === undefined ? -1 : 0) - (b.rank === undefined ? -1 : 0) || a.d - b.d)
    const kept = []
    let n = 0
    for (const l of shown) {
      const w = l.bw * l.k * 0.5
      const h = l.bh * l.k
      const box = [l.sx - w, l.sy - h, l.sx + w, l.sy]
      const free = l.rank === undefined || (n < 6 && !kept.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]))
      l.hide = !free
      if (!free) continue
      if (l.rank !== undefined) n++
      kept.push(box)
    }
  }
  update(camera, t) {
    for (const l of this.list) {
      let show = l.on
      if (show) {
        v.set(l.x, l.y, l.z)
        const d = v.distanceTo(camera.position)
        v.project(camera)
        show = v.z < 1 && d < l.far && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.2
        if (show) {
          const k = d <= l.near ? 1 : Math.max(l.min, 1 - ((d - l.near) / (l.far - l.near)) * (1 - l.min) * 1.6)
          const fade = Math.min(1, (l.far - d) / (l.far * 0.18))
          const jig = l.shake > 0 ? Math.sin(t * 60) * 7 * l.shake : 0
          l.el.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * this.w + jig).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * this.h).toFixed(1)}px, 0) translate(-50%, -100%) scale(${k.toFixed(3)})`
          Object.assign(l, { sx: (v.x * 0.5 + 0.5) * this.w, sy: (-v.y * 0.5 + 0.5) * this.h, k, d })
          const o = (l.hide ? 0 : fade).toFixed(2)
          if (o !== l.o) l.el.style.opacity = l.o = o
        }
      }
      if (show !== l.shown) {
        l.shown = show
        l.el.style.display = show ? '' : 'none'
      }
    }
    this.sort(t)
  }
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
