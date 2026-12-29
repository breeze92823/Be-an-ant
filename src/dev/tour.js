// DEV ONLY: helpers for trying the journey by hand or from tests, loaded with ?tour as window.T.
import { AREAS, EGGS, LINKS, ZONES } from '../game/data.js'
import { burrowMouth } from '../game/route.js'
import { groundAt } from '../game/terrain.js'

export function createTour(g) {
  const errs = []
  window.addEventListener('error', (e) => errs.push(`${e.message} ${(e.filename || '').split('/').pop()}:${e.lineno}`))
  window.addEventListener('unhandledrejection', (e) => errs.push(String(e.reason?.stack ?? e.reason).slice(0, 300)))
  const me = () => g.sim.players.get('me')
  const wait = (s) => new Promise((r) => setTimeout(r, s * 1000))
  return {
    errs, me, wait,
    // A colony of the strength a zone asks for.
    strong(level = 40, more = {}) {
      const kinds = Object.values(EGGS).flatMap((e) => e.kinds)
      const sp = Array.from({ length: 24 }, (_, i) => ({ u: i + 1, k: kinds[(i * 7 + 2) % kinds.length], s: i % 4, l: 0 }))
      g.cheat({ level, ants: Math.min(100, level * 4), cookies: 5e7, up: { strength: 4, speed: 3, loads: 1 }, sp, nu: 40, seen_ants: sp.map((a) => a.k), zones: ZONES.map((z) => z.id), burrows: ZONES.filter((z) => z.burrow).map((z) => z.id), gates: LINKS.map((l) => l.id), items: { gcrumb: 9, peanutdust: 3, milk: 3, chiliseed: 4, clover: 9, dew: 1 }, drinks: { sugar: 2, tea: 1 }, foes: { spider: 1, frog: 1 }, ...more })
      g.sim.handle('me', 'best')
    },
    async zone(id, x, z, yaw) {
      g.scenes.stop()
      const a = AREAS[id]
      const m = a.burrow ? burrowMouth(a) : { x: 0, z: 30 }
      const X = x ?? m.x
      const Z = z ?? m.z
      const p = me()
      p.safeUntil = 0
      g.sim.enter(p, id, { x: X, z: Z, y: groundAt(a, X, Z), yaw: yaw ?? Math.atan2(-X, -Z) })
      await wait(0.7)
      g.scenes.stop()
      return g.world.builtIn
    },
    // The worst case of every zone: all players with full colonies in it and a fight going on. Highest of four views.
    async measure(ids = ZONES.map((z) => z.id), each = 1.4) {
      const out = {}
      for (const id of ids) {
        const ms = await this.zone(id)
        const a = AREAS[id]
        const at = a.guard ? { x: a.guard.x - 4, z: a.guard.z + 6 } : { x: 0, z: 26 }
        for (const p of g.sim.players.values()) if (p.id !== 'me') {
          const n = p.plot
          g.sim.enter(p, id, { x: at.x - 6 + n * 2.4, z: at.z + 3 + (n % 2) * 2, y: groundAt(a, at.x, at.z), yaw: Math.PI })
        }
        const p = me()
        Object.assign(p, { x: at.x, z: at.z })
        g.teleport(at.x, at.z, Math.PI)
        const r = { ms: Math.round(ms), calls: 0, tris: 0, fps: 0 }
        p.busy = true
        for (let k = 0; k < 4; k++) {
          g.turn(k * 1.57)
          await wait(each / 4)
          r.calls = Math.max(r.calls, g.info.calls)
          r.tris = Math.max(r.tris, g.info.tris)
        }
        r.fps = Math.round(g.quality.fps)
        p.busy = false
        out[id] = r
      }
      return out
    },
    // Lifts the Royal Feast and carries it home through every gate on the way.
    async feast() {
      this.strong(50, { up: { strength: 5, speed: 5, loads: 2 }, sp: Array.from({ length: 10 }, (_, i) => ({ u: i + 1, k: 'royalant', s: 1, l: 0 })), nu: 20, foes: {} })
      await this.zone('fridge')
      const p = me()
      const log = []
      const f = [...g.sim.zoneOf(p).foods.values()].find((x) => x.type === 'feast')
      g.teleport(f.x - 8, f.z + 5, 2)
      await wait(0.8)
      p.safeUntil = Date.now() + 120000
      await g.use(1.6)
      await wait(0.6)
      log.push(['lifted', p.loads.map((l) => l.type)])
      for (const id of ['fridgedoor', 'kitchendoor', 'reddoor', 'porchgate', 'molegate', 'cut1']) {
        const l = LINKS.find((x) => x.id === id).b
        g.teleport(l.x * 0.94, l.z * 0.97)
        await wait(0.5)
        await g.use(0.5)
        for (let i = 0; i < 20 && p.zone === l.zone; i++) await wait(0.1)
        await wait(0.7)
        g.scenes.stop()
        log.push([p.zone, p.loads.length, g.client.mine().colony.loads.length])
      }
      const home = g.sim.homeSpot(p.plot)
      g.teleport(home.x, home.z)
      await wait(1.6)
      return { log, feast: p.profile.feast, left: p.loads.length }
    },
    // Memory after many zone changes.
    async changes(n = 20) {
      const m = () => [g.renderer.info.memory.geometries, g.renderer.info.memory.textures, g.colliders()]
      const ids = ['beds', 'pond', 'garden', 'kitchen', 'play']
      const out = []
      for (let i = 0; i < n; i++) {
        await this.zone(ids[i % ids.length])
        if (i % ids.length === 0) out.push(m())
      }
      return out
    },
    // Everything on screen at once, then: what overlaps, and what permanent HUD is in the middle 60%?
    layout() {
      g.cheat({ stats: { ...me().profile.stats, eggs: 3 }, items: { clover: 2 }, fx: { sugar: 5e5, tea: 5e5 } })
      const hud = document.querySelector('.hud')
      hud.querySelector('.hearts').classList.add('show')
      g.hud.boss({ name: 'Spider', hp: 0.5, guard: true })
      g.hud.newItem('bag')
      document.body.classList.toggle('touch-ui', matchMedia('(pointer: coarse)').matches)
      const w = innerWidth
      const h = innerHeight
      const names = ['.quest', '.nestbar', '.boss', '.stat.cookies', '.stat.weight', '.side-btn', '.hot', '.hearts', '.drinks span', '.touch-btn.action', '.touch-btn.jump', '.touch-btn.drop', '.touch-btn.more']
      const more = document.querySelector('.touch-btn.more')
      const drop = document.querySelector('.touch-btn.drop')
      const was = [more.hidden, drop.hidden]
      more.hidden = drop.hidden = false
      const list = names.flatMap((n) => [...document.querySelectorAll(n)].map((e) => [n, e.getBoundingClientRect(), getComputedStyle(e)])).filter(([, r, s]) => r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none')
      const out = { size: `${w}x${h}`, overlap: [], middle: [], outside: [], small: [] }
      list.forEach(([n, r], i) => {
        if (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1) out.outside.push(n)
        if (r.right > w * 0.2 + 2 && r.left < w * 0.8 - 2 && r.bottom > h * 0.2 + 2 && r.top < h * 0.8 - 2) out.middle.push([n, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)].join(' '))
        if (['.side-btn', '.hot', '.touch-btn.action'].includes(n) && Math.min(r.width, r.height) < 43.5) out.small.push(n)
        for (const [m, q] of list.slice(i + 1)) if (r.left < q.right - 2 && r.right > q.left + 2 && r.top < q.bottom - 2 && r.bottom > q.top + 2) out.overlap.push(`${n} + ${m}`)
      })
      ;[more.hidden, drop.hidden] = was
      return out
    },
    // Fights the guard here and steps out of every mark.
    async fight(max = 45) {
      const p = me()
      const f = [...g.sim.zoneOf(p).foes.values()].find((x) => x.guard)
      await g.go(f.x - 4, f.z + 5, { near: 2.5 })
      const t0 = performance.now()
      let hits = 0
      let hearts = p.hearts
      await g.pump(max, () => {
        if (f.state === 'down') return true
        if (p.hearts < hearts) hits++
        hearts = p.hearts
        g.inputState.action = true
        const s = f.strike
        let dx = f.x - p.x
        let dz = f.z - p.z
        const d = Math.hypot(dx, dz) || 1
        if (s) {
          if (s.a.shape === 'line') [dx, dz] = [s.dz, -s.dx]
          else [dx, dz] = [p.x - s.x || 0.1, p.z - s.z]
        } else if (d < 6) dx = dz = 0
        const l = Math.hypot(dx, dz)
        const yaw = g.yaw()
        g.inputState.move.x = l ? (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / l : 0
        g.inputState.move.z = l ? (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / l : 0
      })
      g.inputState.action = false
      g.inputState.move.x = g.inputState.move.z = 0
      return { down: f.state === 'down', seconds: Math.round((performance.now() - t0) / 100) / 10, hits, hearts: p.hearts }
    },
  }
}
