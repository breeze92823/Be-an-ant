import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as R from '../src/game/rules.js'
import { AREAS, FOODS } from '../src/game/data.js'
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
  assert.equal(a.loads.length, 1)
  g.sim.handle('b', 'lift', { id: cheese.id })
  assert.equal(g.of('no').at(-1).msg.why, 'gone')
  g.sim.handle('a', 'hatch')
  assert.notEqual(a.profile.ants, 101)
  g.sim.leave('a')
  assert.equal(g.sim.foods.get(cheese.id).by, null, 'the cheese is back on the ground')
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
  assert.ok(g.sim.foods.size < 72 + 40, `food does not pile up (${g.sim.foods.size})`)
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
