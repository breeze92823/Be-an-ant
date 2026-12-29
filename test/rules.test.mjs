import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as R from '../src/game/rules.js'
import { AREAS, FOODS } from '../src/game/data.js'
import { alongRoute, routeHome } from '../src/game/route.js'
import { Sim } from '../src/game/sim.js'
import { run } from './run-cases.mjs'

const cases = JSON.parse(readFileSync(new URL('./rules-cases.json', import.meta.url)))
test('shared cases: single rules', () => {
  for (const c of cases.calls) assert.deepStrictEqual(JSON.parse(JSON.stringify(R[c.fn](...c.args))), c.out, `${c.fn}(${JSON.stringify(c.args)})`)
})
for (const s of cases.stories) test(`shared case: ${s.name}`, () => assert.deepStrictEqual(run(R, s), s.end))

function room() {
  let t = 1_800_000_000_000
  let seed = 99
  const log = []
  const sim = new Sim({ now: () => t, rng: () => (seed = (seed * 16807) % 2147483647) / 2147483647, out: (to, type, msg) => log.push({ to, type, msg }) })
  const walk = (id, x, z) => {
    const p = sim.players.get(id)
    for (let i = 0; i < 600; i++) {
      const d = Math.hypot(x - p.x, z - p.z)
      if (d < 0.3) return
      t += 100
      const s = Math.min(1.2, d)
      sim.handle(id, 'pose', { x: p.x + ((x - p.x) / d) * s, y: 0, z: p.z + ((z - p.z) / d) * s, r: 0, s: 12 })
    }
  }
  return { sim, log, walk, wait: (s) => { for (let i = 0; i < s * 10; i++) { t += 100; sim.tick() } }, of: (type) => log.filter((l) => l.type === type) }
}

test('a newcomer finds a crumb one ant can carry and is paid for it', () => {
  const g = room()
  g.sim.join('a', {})
  const p = g.sim.players.get('a')
  const f = [...g.sim.foods.values()].find((x) => x.type === 'crumb' && x.kg <= 5 && Math.hypot(x.x - p.x, x.z - p.z) < 14)
  assert.ok(f)
  g.walk('a', f.x, f.z)
  g.sim.handle('a', 'lift', { id: f.id })
  assert.equal(p.loads.length, 1)
  const home = g.sim.homeSpot(p.plot)
  g.walk('a', home.x, home.z)
  assert.equal(p.loads.length, 0)
  assert.ok(p.profile.cookies >= 15, 'enough for the first ant')
})
test('refuses speed, distance, weight and food in other hands', () => {
  const g = room()
  g.sim.join('a', {})
  g.sim.join('b', {})
  const a = g.sim.players.get('a')
  const at = [a.x, a.z]
  g.sim.handle('a', 'pose', { x: a.x + 60, y: 0, z: a.z })
  assert.deepStrictEqual([a.x, a.z], at, 'no teleport')
  const far = [...g.sim.foods.values()].find((f) => Math.hypot(f.x - a.x, f.z - a.z) > 60)
  g.sim.handle('a', 'lift', { id: far.id })
  assert.equal(g.of('no').at(-1).msg.why, 'far')
  const cheese = [...g.sim.foods.values()].find((f) => f.type === 'cheese')
  g.walk('a', cheese.x, cheese.z)
  g.sim.handle('a', 'lift', { id: cheese.id })
  assert.equal(g.of('no').at(-1).msg.why, 'heavy')
  a.profile.ants = 100
  a.profile.level = 25
  a.profile.up.strength = 5
  g.walk('a', cheese.x + 1, cheese.z)
  g.sim.handle('a', 'lift', { id: cheese.id })
  assert.equal(a.hauls.length, 1)
  g.sim.handle('b', 'lift', { id: cheese.id })
  assert.equal(g.of('no').at(-1).msg.why, 'gone')
  g.sim.handle('a', 'hatch')
  assert.notEqual(a.profile.ants, 101)
  g.sim.leave('a')
  assert.ok(!g.sim.foods.has(cheese.id) && a.profile.index.cheese.n === 1, 'the cheese was on its way: it counts')
  assert.deepStrictEqual(g.sim.plots.filter(Boolean), ['b'])
})
test('everyone always has four pieces they can lift near their plot', () => {
  const g = room()
  for (let i = 0; i < 6; i++) g.sim.join(`p${i}`, {})
  assert.equal(g.sim.join('late', {}), -1, 'six plots')
  g.wait(20)
  for (const p of g.sim.players.values()) {
    const plot = AREAS.garden.plots[p.plot]
    const n = [...g.sim.foods.values()].filter((f) => !f.by && f.kg <= R.power(p.profile) && Math.hypot(f.x - plot.x, f.z - plot.z) < 34).length
    assert.ok(n >= 4, `${p.id} has ${n}`)
  }
  for (const f of g.sim.foods.values()) if (!f.extra) assert.ok(!g.sim.blocked(f.x, f.z, 0), `${f.type} inside something`)
  assert.ok(g.sim.foods.size < 65 + 40, `food does not pile up (${g.sim.foods.size})`)
})
test('one player alone can lift the treat, and is paid once', () => {
  const g = room()
  g.sim.join('a', {})
  const a = g.sim.players.get('a')
  g.wait(110)
  assert.ok(g.sim.treat)
  g.walk('a', 0, 24)
  g.sim.handle('a', 'treat', { on: true })
  g.wait(4)
  assert.equal(g.sim.treat, null)
  assert.equal(a.profile.stats.treats, 1)
  assert.ok(a.profile.cookies >= 25)
})
test('golden food pays five times and foods keep their table', () => {
  assert.equal(R.foodValue('acorn', 40, true), Math.round(40 * FOODS.acorn.rate * 5))
})

// --- Ant teams ---
function colony(ants, up = {}) {
  const g = room()
  g.sim.join('a', { profile: { level: 25, ants, up, stats: { delivered: 5 } } })
  const p = g.sim.players.get('a')
  let id = 5000
  // Food of a known weight, right where the player stands.
  const lift = (type, kg) => {
    const f = { id: id++, type, kg, x: p.x + 1, z: p.z, r: 0, golden: false, by: null, at: 0, extra: true }
    g.sim.foods.set(f.id, f)
    g.wait(0.3)
    g.sim.handle('a', 'lift', { id: f.id })
    return f
  }
  const away = () => Object.assign(p, { x: 0, z: 40 })
  away()
  return { ...g, p, lift, away }
}
test('a team brings food home alone and is paid once, wherever the player is', () => {
  const g = colony(5)
  const f = g.lift('crumb', 8)
  assert.deepEqual([g.p.loads.length, g.p.hauls.length], [0, 1])
  assert.equal(g.sim.freeCrew(g.p).plain, 3, 'its two ants are busy')
  const h = g.p.hauls[0]
  g.wait((h.end - h.at) / 1000 - 1)
  assert.equal(g.p.profile.cookies, 0, 'not before they arrive')
  g.wait(1.5)
  assert.equal(g.p.hauls.length, 0)
  assert.equal(g.sim.freeCrew(g.p).plain, 5)
  assert.equal(g.p.profile.index.crumb.n, 1)
  assert.equal(g.of('deliver').length, 1)
  assert.ok(g.of('deliver')[0].msg.team && !g.sim.foods.has(f.id))
  assert.ok(g.p.profile.cookies > 0)
})
test('one team at first, three with every Extra Load, and one piece in the hands', () => {
  for (const [loads, teams] of [[0, 1], [1, 2], [2, 3]]) {
    const g = colony(40, { loads })
    for (let i = 0; i < teams; i++) g.lift('leaf', 2)
    assert.deepEqual([g.p.hauls.length, g.p.loads.length], [teams, 0])
    g.lift('leaf', 2)
    assert.deepEqual([g.p.hauls.length, g.p.loads.length], [teams, 1], 'the next one is carried')
    g.lift('leaf', 2)
    assert.equal(g.of('no').at(-1).msg.why, 'hands')
  }
})
test('the player carries what the followers can not lift alone', () => {
  const g = colony(2)
  g.lift('crumb', 15) // three ants, so the player too
  assert.deepEqual([g.p.hauls.length, g.p.loads.length], [0, 1])
  const alone = colony(0)
  alone.lift('leaf', 2)
  assert.deepEqual([alone.p.hauls.length, alone.p.loads.length], [0, 1])
  const busy = colony(4)
  busy.lift('seed', 20)
  busy.lift('seed', 20)
  assert.equal(busy.of('no').at(-1).msg.why, 'busy')
  busy.lift('acorn', 50)
  assert.deepEqual([busy.of('no').at(-1).msg.why, busy.of('no').at(-1).msg.need, busy.of('no').at(-1).msg.ants], ['heavy', 25, 5])
})
test('respawning and dropping leave a team alone; its ants can not join the Team Lift', () => {
  const g = colony(10)
  g.wait(110)
  Object.assign(g.p, { x: 0, z: 22 })
  g.lift('seed', 20)
  g.sim.handle('a', 'treat', { on: true })
  assert.equal(g.sim.treat.team.get('a'), 35)
  g.sim.handle('a', 'treat', { on: false })
  g.sim.handle('a', 'drop')
  g.sim.handle('a', 'home')
  assert.equal(g.p.hauls.length, 1)
})
test('leaving pays the team, puts down what is in the hands; a late joiner sees the team', () => {
  const g = colony(10)
  g.lift('crumb', 5)
  const hand = g.lift('leaf', 2)
  g.sim.join('b', {})
  assert.equal(g.of('welcome').at(-1).msg.players.find((q) => q.id === 'a').hauls.length, 1)
  const profile = g.sim.leave('a')
  assert.equal(profile.index.crumb.n, 1)
  assert.equal(profile.index.leaf, undefined)
  assert.equal(g.sim.foods.get(hand.id).by, null)
})
test('every way home is short, clear of solids and ends at the mound', () => {
  const area = AREAS.garden
  const g = room()
  const at = {}
  for (let plot = 0; plot < 6; plot++) {
    const goal = R.fromPlot(area.plots[plot], area.mound.x, area.mound.z)
    for (let x = -90; x <= 90; x += 9) for (let z = -60; z <= 60; z += 9) {
      if (g.sim.blocked(x, z, 1.5)) continue
      const w = routeHome(area, plot, x, z, 5)
      const straight = Math.hypot(x - goal.x, z - goal.z)
      assert.ok(w.length < straight * 1.45 + 12, `${x},${z} to ${plot}: ${w.length} m for ${straight}`)
      alongRoute(w.points, w.length, at)
      assert.ok(Math.abs(Math.hypot(at.x - goal.x, at.z - goal.z) - 5) < 0.1, 'ends at the mound')
      for (let d = 0; d < w.length; d += 0.5) {
        alongRoute(w.points, d, at)
        for (const o of area.props) if (o.r) assert.ok(Math.hypot(at.x - o.x, at.z - o.z) > o.r - 0.1, `through a ${o.kind}`)
      }
    }
  }
})
