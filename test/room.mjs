// A room with its own clock and dice, for the tests.
import { LINKS, ZONES } from '../src/game/data.js'
import { Sim } from '../src/game/sim.js'

export function room() {
  let t = 1_800_000_000_000
  let seed = 99
  const log = []
  const sim = new Sim({ now: () => t, rng: () => (seed = (seed * 16807) % 2147483647) / 2147483647, out: (to, type, msg) => log.push({ to, type, msg }) })
  const g = { sim, log, of: (type, to) => log.filter((l) => l.type === type && (!to || l.to === to)).map((l) => l.msg), last: (type, to) => g.of(type, to).at(-1), wait: (s, each) => { for (let i = 0; i < s * 20; i++) { t += 50; each?.(); sim.tick() } }, skip: (ms) => (t += ms), now: () => t }
  g.join = (id, profile) => {
    sim.join(id, { profile })
    const p = sim.players.get(id)
    p.put = (x, z) => Object.assign(p, { x, z, budget: 0, budgetAt: t })
    p.do = (type, msg) => sim.handle(id, type, msg)
    return p
  }
  return g
}
export const strong = (more = {}) => ({ v: 2, level: 40, ants: 100, cookies: 1e8, zones: ZONES.map((z) => z.id), burrows: ZONES.filter((z) => z.burrow).map((z) => z.id), gates: LINKS.map((l) => l.id), stats: { delivered: 50, earned: 1e9 }, ...more })
