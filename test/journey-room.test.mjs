// The journey: zones, gates, lifting with special ants, eggs, fights, crafting, away time, old saves and cheats.
import assert from 'node:assert'
import { test } from 'node:test'
import { AREAS, FIGHT, LINKS } from '../src/game/data.js'
import * as J from '../src/game/journey.js'
import * as R from '../src/game/rules.js'
import { burrowMouth } from '../src/game/route.js'
import { room, strong } from './room.mjs'

// --- Zones in the room ---
test('a new colony opens the fence and walks in; others keep their own gates; zones do not mix', () => {
  const g = room()
  const a = g.join('a', { v: 2, level: 3, ants: 7, stats: { delivered: 5 } })
  const b = g.join('b', { v: 2, level: 3, ants: 8, stats: { delivered: 5 } })
  const at = LINKS.find((l) => l.id === 'fence').a
  a.put(at.x, at.z)
  a.do('gate', { id: 'fence' })
  assert.deepEqual([g.last('no').why, g.last('no').need], ['ants', 8])
  a.profile.ants = 8
  a.do('travel', { gate: 'fence' })
  assert.equal(g.last('no').why, 'locked')
  a.do('gate', { id: 'fence' })
  a.do('gate', { id: 'fence' })
  assert.deepEqual(a.profile.gates, ['fence'])
  a.do('travel', { gate: 'fence' })
  assert.equal(a.zone, 'beds')
  assert.ok(g.last('area', 'a').first && g.last('area', 'a').foods.length > 20 && g.last('area', 'a').foes.length === 3)
  assert.equal(g.last('away', 'b').id, 'a')
  b.put(at.x, at.z)
  b.do('travel', { gate: 'fence' })
  assert.equal(b.zone, 'garden', 'the gate is open for the other one only')
  g.wait(1)
  const seen = g.log.length
  const f = [...g.sim.zone('beds').foods.values()].find((x) => x.type === 'petal')
  a.put(f.x, f.z)
  a.do('lift', { id: f.id })
  const mine = g.log.slice(seen).filter((l) => l.type === 'haul' || l.type === 'lift')
  assert.ok(mine.length && mine.every((l) => l.to === 'a'))
  assert.deepEqual(a.profile.burrows, ['beds'], 'the Burrow by the entrance is found at once')
  g.wait(25)
  assert.equal(a.profile.index.petal.n, 1, 'paid at the Burrow')
  a.put(20, 0)
  a.do('travel', { burrow: 'garden' })
  assert.equal(g.last('no').why, 'far')
  const m = burrowMouth(AREAS.beds)
  a.put(m.x, m.z)
  a.do('travel', { burrow: 'garden' })
  assert.equal(a.zone, 'garden')
})
test('the server refuses false gates, travel, eggs, items and teams', () => {
  const g = room()
  const a = g.join('a', { v: 2, level: 3, ants: 8, cookies: 5000, stats: { delivered: 5 } })
  a.do('gate', { id: 'reddoor' })
  a.do('gate', { id: '__proto__' })
  a.do('travel', { burrow: 'fridge' })
  a.do('travel', { gate: 'toys' })
  a.do('egg', { id: 'garden', n: 1, at: 0 })
  a.do('craft', { d: 'sugar', at: 0 })
  a.do('drink', { d: 'sugar' })
  a.do('drink', { d: 'constructor' })
  a.do('equip', { u: 4, on: true })
  a.do('fuse', { ids: 'abc' })
  a.do('claim', { page: 'zones' })
  a.do('claim', { task: 'week' })
  a.do('starter')
  a.do('collect')
  a.do('pick', { id: 1 })
  a.do('fight', { id: 1 })
  assert.deepEqual([a.zone, a.profile.cookies, a.profile.gates, a.profile.sp, a.profile.own], ['garden', 5000, [], [], []])
  const p = R.newProfile(0)
  assert.equal(J.openGate(Object.assign(p, { ants: 100 }), 'cut1', 'a').why, 'farside', 'shortcuts open from the far side')
})
test('food carried through a gate is dropped and paid where it is, and the Royal Feast only at home', () => {
  const g = room()
  const a = g.join('a', strong({ up: { strength: 5 }, sp: Array.from({ length: 10 }, (_, i) => ({ u: i + 1, k: 'royalant' })), team: Array.from({ length: 10 }, (_, i) => i + 1) }))
  const tr = (link, side) => {
    const l = LINKS.find((x) => x.id === link)
    a.put(l[side].x, l[side].z)
    a.do('travel', { gate: link })
  }
  g.sim.enter(a, 'fridge', { x: 0, y: 0, z: 0, yaw: 0 })
  const feast = [...g.sim.zone('fridge').foods.values()].find((f) => f.type === 'feast')
  a.put(feast.x, feast.z)
  a.do('lift', { id: feast.id })
  assert.equal(a.loads[0].type, 'feast')
  const m = burrowMouth(AREAS.fridge)
  a.put(m.x, m.z)
  a.do('deliver')
  assert.equal(a.loads.length, 1, 'too big for a Burrow')
  a.do('travel', { burrow: 'garden' })
  assert.equal(g.last('no').why, 'hands')
  for (const [l, s] of [['fridgedoor', 'b'], ['kitchendoor', 'b'], ['reddoor', 'b'], ['porchgate', 'b'], ['molegate', 'b'], ['cut1', 'b']]) tr(l, s)
  assert.equal(a.zone, 'garden')
  a.do('drop')
  assert.ok(g.sim.foods.has(feast.id) && !g.sim.zone('fridge').foods.has(feast.id))
  g.wait(1)
  const f = g.sim.foods.get(feast.id)
  a.put(f.x, f.z)
  a.do('lift', { id: feast.id })
  const home = g.sim.homeSpot(a.plot)
  a.put(home.x, home.z)
  a.do('deliver')
  assert.equal(a.profile.feast, 1)
  assert.ok(g.sim.publicInfo(a).feast)
})

// --- Fights ---
test('a guard falls in about 12 s to a colony of its power, pays everyone who helped, and gives its key for good', () => {
  const g = room()
  const a = g.join('a', { v: 2, level: 8, ants: 33, zones: ['garden', 'beds'], stats: { delivered: 5 } })
  const b = g.join('b', { v: 2, level: 8, ants: 33, zones: ['garden', 'beds'], stats: { delivered: 5 } })
  const c = g.join('c', { v: 2, level: 8, ants: 0, zones: ['garden', 'beds'], stats: { delivered: 5 } })
  for (const p of [a, b, c]) g.sim.enter(p, 'beds', { x: 0, y: 0, z: 0, yaw: 0 })
  const foe = [...g.sim.zone('beds').foes.values()].find((f) => f.guard)
  let s = 0
  while (foe.state !== 'down' && s < 40) {
    g.wait(0.25, () => {
      for (const p of [a, c]) Object.assign(p, { hearts: 5, x: foe.x + 4, z: foe.z })
    })
    a.do('fight', { id: foe.id })
    if (s < 0.3) c.do('fight', { id: foe.id })
    s += 0.25
  }
  assert.ok(s > 10 && s < 14, `${s} s`)
  assert.equal(a.profile.foes.spider, 1)
  assert.equal(b.profile.foes.spider, undefined, 'only watching gives nothing')
  assert.equal(c.profile.foes.spider, undefined, 'under 5% gives nothing')
  const gift = g.of('gift', 'a').find((m) => m.from === 'foe')
  assert.ok(gift.first && gift.cookies > 0 && Object.keys(gift.items).length)
  a.put(LINKS[2].a.x, LINKS[2].a.z)
  a.do('gate', { id: 'spiderdoor' })
  assert.ok(a.profile.gates.includes('spiderdoor'))
  g.skip(FIGHT.guardBack * 1000)
  g.wait(1)
  assert.notEqual(foe.state, 'down', 'it is back after ten minutes')
  assert.equal(a.profile.foes.spider, 1, 'and the key stays')
})
test('attacks announce themselves; stepping aside avoids them; a knock-out costs only the load', () => {
  for (const kind of ['beds', 'pond', 'porch', 'living']) {
    const g = room()
    const a = g.join('a', strong({ cookies: 777 }))
    g.sim.enter(a, kind, { x: 0, y: 0, z: 0, yaw: 0 })
    const foe = [...g.sim.zone(kind).foes.values()].find((f) => f.guard)
    a.put(foe.x - 6, foe.z + 3)
    // Dodging with 150 ms of delay: whoever leaves the marked ground in time is never hit.
    let strike = null
    g.wait(25, () => {
      const s = foe.strike
      if (s && s !== strike) strike = s
      if (s && g.now() > s.at + 300) {
        // Away from it at walking pace.
        const side = s.a.shape === 'line' ? { x: s.dz, z: -s.dx } : (() => { const dx = a.x - s.x || 0.1; const dz = a.z - s.z; const d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d } })()
        const k = s.a.shape === 'line' && (a.x - s.x) * side.x + (a.z - s.z) * side.z < 0 ? -1 : 1
        a.put(a.x + side.x * k * 0.5, a.z + side.z * k * 0.5)
      }
    })
    assert.ok(strike, `${kind}: it attacked`)
    assert.ok(g.of('strike').every((m) => m.hit - m.at >= 700))
    assert.equal(g.of('hit').filter((m) => m.by === foe.id).length, 0, `${kind}: every hit could be dodged`)
  }
  const g = room()
  const a = g.join('a', strong({ cookies: 777, ants: 20, items: { clover: 3 } }))
  g.sim.enter(a, 'beds', { x: 0, y: 0, z: 0, yaw: 0 })
  const foe = [...g.sim.zone('beds').foes.values()].find((f) => f.guard)
  g.wait(3)
  g.wait(60, () => { if (!g.of('ko').length) a.put(foe.x + 1, foe.z) })
  assert.equal(g.of('ko', 'a').length, 1)
  assert.ok(g.of('snap', 'a').some((m) => m.up))
  const m = burrowMouth(AREAS.beds)
  assert.ok(Math.hypot(a.x - m.x, a.z - m.z) < 1 && a.hearts === 5)
  assert.deepEqual([a.profile.cookies, a.profile.ants, a.profile.items.clover], [777, 20, 3])
})
test('nobody is hurt in a window, in a cutscene or in the yard', () => {
  const g = room()
  const a = g.join('a', strong())
  g.sim.enter(a, 'beds', { x: 0, y: 0, z: 0, yaw: 0 })
  const foe = [...g.sim.zone('beds').foes.values()].find((f) => f.guard)
  g.wait(3)
  a.do('busy', { on: true })
  g.wait(20, () => a.put(foe.x + 1, foe.z))
  assert.equal(g.of('hit').length, 0)
  assert.equal(AREAS.garden.guard, undefined)
  assert.equal(AREAS.garden.hazards.length, 0)
})

