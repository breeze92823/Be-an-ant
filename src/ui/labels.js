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
          const o = fade.toFixed(2)
          if (o !== l.o) l.el.style.opacity = l.o = o
        }
      }
      if (show !== l.shown) {
        l.shown = show
        l.el.style.display = show ? '' : 'none'
      }
    }
  }
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
