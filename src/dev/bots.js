// DEV ONLY (dynamic import behind import.meta.env.DEV, so never in a build): test neighbours that really play
// through the simulation, to check looks, load and shared food. ?bots=5&botants=100
import { AREA } from '../config.js'
import { MOVE } from '../game/data.js'
import * as R from '../game/rules.js'
import { localLook } from '../ant/look.js'

export function addBots(sim, n, ants) {
  const wears = [
    { body: 'ember', deco: 'flag', egg: 'mint', trail: 'petals' }, { body: 'clover', deco: 'lanterns', egg: 'speckled', trail: 'bubbles' }, { body: 'bubblegum', deco: 'umbrella', egg: 'sunset', trail: 'stars' },
    { body: 'royal', deco: 'windmill', egg: 'galaxy', trail: 'none' }, { body: 'crystal', deco: 'crown', egg: 'golden', trail: 'firefly' },
  ]
  const bots = []
  for (let i = 0; i < n; i++) {
    const level = ants ? Math.max(1, Math.ceil(ants / 4)) : [3, 7, 12, 18, 25][i % 5]
    const own = Object.entries(wears[i % 5]).map(([s, id]) => `${s}:${id}`)
    const profile = { level, ants: ants || level * 4, own, wear: wears[i % 5], up: { strength: i % 6, speed: 1, loads: i % 3 }, stats: { delivered: 9 } }
    const id = `bot${i}`
    if (ants >= 40) Object.assign(profile, { v: 2, sp: ['honeypot', 'rainbow', 'soda', 'galaxy'].map((k, u) => ({ u: u + 1, k })), team: [1, 2, 3, 4] })
    sim.join(id, { profile, name: ['Pip', 'Biscuit', 'Nutmeg', 'Clover', 'Waffles'][i % 5], look: localLook(i + 1) })
    bots.push({ id, wait: i })
  }
  let last = sim.now()
  setInterval(() => {
    const dt = Math.min(0.2, (sim.now() - last) / 1000)
    last = sim.now()
    for (const b of bots) {
      const p = sim.players.get(b.id)
      if (!p) continue
      if (b.wait > 0) {
        b.wait -= dt
        if (p.s) sim.handle(b.id, 'pose', { x: p.x, y: 0, z: p.z, r: p.yaw, s: 0 })
        continue
      }
      const home = sim.homeSpot(p.plot)
      let goal = home
      if (!p.loads.length) {
        let f = sim.foods.get(b.food)
        if (!f || f.by) {
          const ask = { crew: sim.freeCrew(p), carrying: false, teams: p.hauls.length }
          const list = [...sim.foods.values()].filter((x) => !x.by && R.liftPlan(p.profile, { ...ask, kg: x.kg }).how).sort((a, c) => c.kg / (20 + Math.hypot(c.x - p.x, c.z - p.z)) - a.kg / (20 + Math.hypot(a.x - p.x, a.z - p.z)))
          f = list[0]
          b.food = f?.id
        }
        if (f) goal = f
      }
      const dx = goal.x - p.x
      const dz = goal.z - p.z
      const d = Math.hypot(dx, dz)
      if (d < (goal === home ? 1.5 : 3)) {
        if (goal !== home) sim.handle(b.id, 'lift', { id: goal.id })
        b.wait = 0.8 + Math.random() * 1.5
        continue
      }
      const v = MOVE.walk * 0.9
      // Round the big plants.
      let a = Math.atan2(dx, dz)
      for (const o of AREA.props) {
        if (!o.r || o.kind === 'log') continue
        const ox = o.x - p.x
        const oz = o.z - p.z
        const od = Math.hypot(ox, oz)
        if (od < o.r + 3.5 && Math.cos(Math.atan2(ox, oz) - a) > 0.2) a += Math.sin(Math.atan2(ox, oz) - a) > 0 ? -1 : 1
      }
      sim.handle(b.id, 'pose', { x: p.x + Math.sin(a) * v * dt, y: 0, z: p.z + Math.cos(a) * v * dt, r: a, s: v })
    }
  }, 50)
}
