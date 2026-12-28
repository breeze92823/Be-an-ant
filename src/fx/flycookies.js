// Cookies that burst out of the nest and fly to the counter on the HUD. A fixed pool of HTML images.
import { Vector3 } from 'three'
import { ICON } from '../ui/icons.js'

const v = new Vector3()
export function createFlyCookies(hud, onLand) {
  const root = document.createElement('div')
  root.className = 'flycookies'
  root.style.cssText = 'position:fixed;inset:0;z-index:13;pointer-events:none;overflow:hidden'
  document.body.append(root)
  const pool = Array.from({ length: 16 }, () => {
    const el = document.createElement('div')
    el.innerHTML = ICON.cookie
    el.style.cssText = 'position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px;display:none;will-change:transform'
    root.append(el)
    return { el, t: -1 }
  })
  return {
    // amount is split over n Cookies; each lands with its part. False = none free.
    from(camera, x, y, z, amount, n) {
      v.set(x, y, z).project(camera)
      const sx = v.z < 1 ? Math.min(innerWidth - 20, Math.max(20, (v.x * 0.5 + 0.5) * innerWidth)) : innerWidth / 2
      const sy = v.z < 1 ? Math.min(innerHeight - 20, Math.max(20, (-v.y * 0.5 + 0.5) * innerHeight)) : innerHeight * 0.7
      const free = pool.filter((c) => c.t < 0).slice(0, Math.max(1, Math.min(n, amount)))
      if (!free.length) return false
      const goal = hud.counter()
      let left = amount
      free.forEach((c, i) => {
        const part = i === free.length - 1 ? left : Math.floor(amount / free.length)
        left -= part
        const a = Math.random() * 6.283
        const r = 40 + Math.random() * 60
        Object.assign(c, { t: 0, wait: i * 0.045, sx, sy, mx: sx + Math.cos(a) * r, my: sy + Math.sin(a) * r * 0.8 - 40, gx: goal.left + goal.width / 2, gy: goal.top + goal.height / 2, part, i, r: Math.random() * 6 })
        c.el.style.display = ''
        c.el.style.transform = `translate(${sx}px,${sy}px) scale(0)`
      })
      return true
    },
    update(dt) {
      for (const c of pool) {
        if (c.t < 0) continue
        if (c.wait > 0) {
          c.wait -= dt
          continue
        }
        c.t += dt / 0.72
        if (c.t >= 1) {
          c.t = -1
          c.el.style.display = 'none'
          onLand(c.part, c.i)
          continue
        }
        // Out of the nest first, a breath, then home.
        const u = c.t < 0.35 ? 0 : ((c.t - 0.35) / 0.65) ** 2.2
        const o = Math.min(1, c.t / 0.3)
        const e = 1 - (1 - o) ** 3
        const x = (c.sx + (c.mx - c.sx) * e) * (1 - u) + c.gx * u
        const y = (c.sy + (c.my - c.sy) * e) * (1 - u) + c.gy * u
        c.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(c.r + c.t * 5).toFixed(2)}rad) scale(${(0.5 + e * 0.6 - u * 0.3).toFixed(2)})`
      }
    },
  }
}
