// The journey: zones, gates, lifting with special ants, eggs, fights, crafting, away time, old saves and cheats.
import assert from 'node:assert'
import { test } from 'node:test'
import { AREAS, EGGS, FOES, FOODS, GATES, LINKS, QUESTS, TIERS, ZONES, FOOD_IDS } from '../src/game/data.js'
import * as J from '../src/game/journey.js'
import * as R from '../src/game/rules.js'
import { BURROW, alongRoute, burrowMouth, routeHome } from '../src/game/route.js'
import { arrival, hazardAt } from '../src/game/sim.js'
import { groundAt } from '../src/game/terrain.js'
import { room } from './room.mjs'

// --- The map ---
test('every zone can be walked: gates, burrows, eggs, benches, secrets, trophies and guards are reachable', () => {
  for (const a of ZONES) {
    if (!a.burrow) continue
    const m = burrowMouth(a)
    const sim = room().sim
    const spots = [...GATES[a.id].map((g) => ({ ...arrival(a, g.end), n: `gate ${g.link.id}` })), ...['egg', 'bench', 'trophy', 'gold', 'guard'].filter((k) => a[k]).map((k) => ({ ...a[k], n: k })), ...a.secrets.map((s) => ({ ...s, n: `secret ${s.id}` })), ...a.pads.map((s) => ({ ...s, n: 'pad' }))]
    for (const s of spots) {
      assert.ok(Math.abs(s.x) < a.half.x && Math.abs(s.z) < a.half.z, `${a.id} ${s.n} is inside`)
      for (const o of a.props) if (o.r) assert.ok(Math.hypot(o.x - s.x, o.z - s.z) > o.r - 0.1, `${a.id} ${s.n} is in a ${o.kind}`)
      const w = routeHome(a, BURROW, s.x, s.z, 2)
      assert.ok(w.length < Math.hypot(s.x - m.x, s.z - m.z) * 1.9 + 45, `${a.id} ${s.n}: ${w.length} m`)
      const at = {}
      let h = groundAt(a, s.x, s.z)
      for (let d = 0; d < w.length; d += 0.4) {
        alongRoute(w.points, d, at)
        const g = groundAt(a, at.x, at.z)
        assert.ok(Math.abs(g - h) < 1.3, `${a.id} ${s.n} climbs a cliff at ${at.x.toFixed(1)},${at.z.toFixed(1)}`)
        h = g
        for (const o of a.props) if (o.r) assert.ok(Math.hypot(at.x - o.x, at.z - o.z) > o.r - 0.3, `${a.id} ${s.n} goes through a ${o.kind}`)
      }
      assert.ok(w.length / 10 < 40, `${a.id} ${s.n} is under 40 s away`)
    }
    const z = sim.zone(a.id)
    for (const type of a.foods) assert.equal([...z.foods.values()].filter((f) => f.type === type).length, FOODS[type].count, `${a.id} has room for its ${type}`)
    assert.ok(a.secrets.length >= 3 && a.foods.length >= 4 && a.look, a.id)
  }
})
test('the journey can be finished: every way opens in some order, and guards come before their keys', () => {
  const p = R.newProfile(0)
  p.ants = 100
  for (let i = 0; i < 40; i++) {
    for (const z of p.zones) if (AREAS[z].guard) p.foes[AREAS[z].guard.kind] = 1
    for (const z of [...p.zones]) for (const g of GATES[z]) {
      J.openGate(p, g.link.id, g.side)
      if (p.gates.includes(g.link.id)) J.enterZone(p, g.other.zone)
    }
  }
  assert.equal(p.zones.length, 14)
  assert.equal(p.gates.length, LINKS.length)
  assert.equal(J.stepTowards(p, 'garden', 'fridge').link.id !== undefined, true)
})
test('hazards and attacks always warn, and zones, quests and eggs point at things that exist', () => {
  for (const z of ZONES) for (const h of z.hazards) {
    assert.ok(h.warn >= 0.7 && h.every > h.warn + h.live)
    assert.equal(hazardAt(h, (h.every - h.at) * 1000)[0], 'warn')
  }
  for (const f of Object.values(FOES)) for (const a of f.attacks) {
    assert.ok(a.warn >= 0.7)
    // Out of it at walking pace, even with the slowest load, before it lands.
    assert.ok((a.shape === 'circle' ? (a.at === 'self' ? a.r * 0.6 : a.r) : a.w / 2 + 0.4) / 10 < a.warn, `${f.name} ${a.id}`)
  }
  for (const q of QUESTS) if (q.food) assert.ok(FOODS[q.food], q.food)
  for (const e of Object.values(EGGS)) assert.ok(AREAS[e.zone].egg)
  assert.ok(Math.abs(Object.values(TIERS).reduce((n, t) => n + t.odds, 0) - 100) < 1e-9)
  assert.equal(FOOD_IDS.length, 74)
})

