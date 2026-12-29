// The journey: zones, gates, lifting with special ants, eggs, fights, crafting, away time, old saves and cheats.
import assert from 'node:assert'
import { test } from 'node:test'
import { ANTS, AREAS, DRINKS, TIERS, TIER_IDS, ZONES } from '../src/game/data.js'
import * as J from '../src/game/journey.js'
import * as R from '../src/game/rules.js'
import { walkable } from '../src/game/terrain.js'
import { room, strong } from './room.mjs'

// --- Lifting ---
test('8 ants with a Honeypot lift 51.3 kg', () => {
  const p = R.newProfile(0)
  Object.assign(p, { ants: 8, level: 3, cookies: 100 })
  assert.equal(R.power(p), 45)
  const r = J.hatchEgg(p, 'garden', 1, 0, () => 0.01)
  assert.equal(r.ants[0].k, 'honeypot')
  assert.ok(J.equip(p, r.ants[0].u, true).ok)
  assert.equal(R.power(p), 51.25)
  assert.equal(R.plainAnts(p), 3)
  assert.equal(J.equip(p, r.ants[0].u, true).why, 'stale')
})
test('a team with a special ant carries what plain ants could not, and it is busy meanwhile', () => {
  const g = room()
  const p = g.join('a', { v: 2, level: 5, ants: 8, sp: [{ u: 1, k: 'honeypot' }], team: [1], stats: { delivered: 5 } })
  p.put(0, 40)
  const put = (id, kg) => g.sim.foods.set(id, { id, type: 'acorn', kg, x: 1, z: 40, r: 0, golden: 0, by: null, at: 0, extra: true })
  put(9001, 40)
  p.do('lift', { id: 9001 })
  assert.deepEqual([p.hauls.length, p.hauls[0].load.sp, p.hauls[0].load.ants], [1, [1], 2])
  assert.deepEqual(g.sim.freeCrew(p), { self: 1, plain: 1, sp: [] })
  p.do('equip', { u: 1, on: false })
  assert.equal(g.last('no').why, 'out')
  g.wait(30)
  assert.equal(g.sim.freeKg(p), 51.25)
  assert.ok(p.profile.cookies > 0)
})
test('equip best fits and beats taking the strongest first; fusing and releasing are safe', () => {
  const p = R.newProfile(0)
  Object.assign(p, { ants: 11, level: 3 })
  p.sp = ['rainbow', 'honeypot', 'honeypot', 'honeypot', 'clover'].map((k, i) => ({ u: i + 1, k, s: 0, l: 0 }))
  p.nu = 6
  J.equipBest(p)
  assert.ok(R.antsUsed(p) <= 11)
  assert.ok(R.power(p) >= (1 + 1 + 17) * 5)
  assert.equal(J.fuse(p, [2, 3, 1]).why, 'unlike')
  assert.equal(J.fuse(p, [2, 2, 3]).why, 'unknown')
  const f = J.fuse(p, [2, 3, 4])
  assert.ok(f.ok && f.ant.s === 1)
  assert.equal(J.fuse(p, [2, 3, 4]).why, 'stale', 'the same request again changes nothing')
  J.lockAnt(p, 5, true)
  assert.equal(J.release(p, 5).why, 'kept')
  J.lockAnt(p, 5, false)
  p.team = []
  assert.ok(J.release(p, 5).ok)
  assert.equal(J.release(p, 5).why, 'unknown')
})
test('eggs keep their shown odds and promises', () => {
  let seed = 5
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const count = Object.fromEntries(TIER_IDS.map((t) => [t, 0]))
  const p = R.newProfile(0)
  p.stats.eggs = 1
  for (let i = 0; i < 20000; i++) {
    p.pity = {}
    count[J.rollTier(p, 'garden', rng())]++
  }
  for (const t of TIER_IDS) assert.ok(Math.abs(count[t] / 200 - TIERS[t].odds) < 1.2, `${t} ${count[t] / 200}`)
  const q = R.newProfile(0)
  q.cookies = 1e9
  J.hatchEgg(q, 'garden', 1, 0, rng)
  let epic = 0
  let legend = 0
  for (let i = 0; i < 400; i++) {
    q.sp.length = 0
    const r = J.hatchEgg(q, 'garden', 1, q.stats.eggs, () => 0.0001)
    const t = TIER_IDS.indexOf(ANTS[r.ants[0].k].tier)
    epic = t >= 2 ? 0 : epic + 1
    legend = t >= 3 ? 0 : legend + 1
    assert.ok(epic < 12 && legend < 60)
  }
  const before = q.cookies
  assert.equal(J.hatchEgg(q, 'garden', 1, q.stats.eggs - 1, rng).why, 'stale')
  assert.equal(q.cookies, before)
})

// --- Drinks, away, small quests ---
test('drinks: made once per request, run only while playing, stack to an hour', () => {
  const g = room()
  const a = g.join('a', strong({ items: { gcrumb: 30, peanutdust: 1, milk: 1 }, stats: { delivered: 5 } }))
  g.sim.enter(a, 'beds', { x: AREAS.beds.bench.x, y: 0, z: AREAS.beds.bench.z - 3, yaw: 0 })
  a.do('busy', { on: true }) // nobody bites while the pot cooks
  const power = R.power(a.profile)
  a.do('craft', { d: 'sugar', at: 0 })
  a.do('craft', { d: 'sugar', at: 0 })
  assert.equal(g.last('no').why, 'stale')
  assert.equal(a.profile.items.gcrumb, 27)
  a.do('craft', { d: 'shake', at: 1 })
  assert.equal(g.last('no').why, 'slots')
  g.wait(4)
  assert.equal(a.profile.drinks.sugar, 1)
  const speed = R.speedBonus(a.profile)
  a.do('drink', { d: 'sugar' })
  assert.ok(Math.abs(R.speedBonus(a.profile) - speed - 0.4) < 1e-6)
  g.wait(600)
  assert.equal(R.speedBonus(a.profile), speed)
  a.do('craft', { d: 'shake', at: 1 })
  g.wait(6)
  a.do('drink', { d: 'shake' })
  assert.ok(Math.abs(R.power(a.profile) / power - 1.2) < 0.001)
  a.do('craft', { d: 'sugar', slow: true, at: 2 })
  const saved = g.sim.leave('a')
  assert.ok(saved.fx.shake > 0)
  g.skip(3 * 3600_000)
  const again = g.join('a', saved)
  assert.equal(again.profile.drinks.sugar, 3, 'the slow brew went on')
  assert.ok(again.profile.fx.shake > 590_000, 'the drink did not')
  again.profile.drinks.sugar = 20
  for (let i = 0; i < 9; i++) again.do('drink', { d: 'sugar' })
  assert.ok(again.profile.fx.sugar <= 3600_000)
})
test('away earnings come from the server clock, stop at eight hours and at 15% of everything, and are paid once', () => {
  const g = room()
  const a = g.join('a', strong({ level: 12, ants: 48 }))
  g.wait(1)
  const saved = structuredClone(g.sim.leave('a'))
  const back = (h, more = {}) => {
    const s = room()
    s.skip(g.now() - s.now() + h * 3600_000)
    return [s, s.join('a', { ...structuredClone(saved), ...more })]
  }
  const [, h2] = back(2)
  const [s8, h8] = back(8)
  const [, h90] = back(90)
  assert.ok(Math.abs(h8.profile.away.c / h2.profile.away.c - 4) < 0.01)
  assert.equal(h90.profile.away.c, h8.profile.away.c)
  assert.equal(h90.profile.away.days, 3)
  const before = h8.profile.cookies
  h8.do('collect')
  h8.do('collect')
  assert.equal(h8.profile.cookies, before + h8.profile.stats.away)
  assert.equal(s8.of('gift').filter((m) => m.from === 'away').length, 1)
  h90.do('collect')
  assert.equal(h90.profile.drinks.sugar, 1, 'a present after three days')
  const [, poor] = back(8, { stats: { delivered: 50, earned: 1000 } })
  assert.ok((poor.profile.away?.c ?? 0) <= 177)
  const [, future] = back(1, { seen: g.now() + 9e10 })
  assert.equal(future.profile.away, null, 'a clock from the future gains nothing')
})
test('three small quests a day and one line a week, paid once', () => {
  const g = room()
  const a = g.join('a', strong())
  assert.equal(a.profile.tasks.list.length, 3)
  J.taskEvent(a.profile, { kg: 1e9, pieces: 99, foe: 99, pick: 99, golden: 9, egg: 9, craft: 9, treat: 9 })
  const c = a.profile.cookies
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) a.do('claim', { task: i })
  assert.equal(a.profile.cookies, c + 3 * R.unitsToCookies(1.6, 40))
  assert.equal(a.profile.tasks.line.at(-1).have, 3)
  J.taskEvent(a.profile, { daily: 9 })
  a.do('claim', { task: 'week' })
  a.do('claim', { task: 'week' })
  assert.equal(a.profile.own.length, 1)
  const day = a.profile.tasks.day
  g.skip(86400_000)
  g.wait(1)
  assert.equal(a.profile.tasks.day, day + 1)
  assert.ok(a.profile.tasks.list.every((q) => q.have === 0))
})
test('Fresh Harvest pays double in one opened zone at a time', () => {
  const p = R.readProfile(strong(), 0)
  const seen = new Set()
  for (let i = 0; i < 13; i++) seen.add(R.harvestZone(p, i * 4 * 3600_000))
  assert.equal(seen.size, 13)
  const load = { type: 'petal', kg: 20, value: 60, zone: R.harvestZone(p, 0) }
  assert.equal(R.deliver(p, load, 0).cookies, 120)
  assert.equal(R.harvestZone(R.newProfile(0), 0), null)
})
test('old saves load with nothing lost', () => {
  const old = { v: 1, cookies: 9_876_543, level: 25, xp: 0, ants: 100, up: { strength: 5, speed: 5, loads: 2 }, own: ['body:royal', 'deco:crown'], wear: { body: 'royal', trail: 'none', deco: 'crown', egg: 'plain' }, index: { cheese: { n: 12, max: 598, c: 1 } }, quest: { i: 27, n: 3 }, stats: { earned: 8e7, delivered: 4000, kg: 9e5, heaviest: 598, treats: 30, golden: 12, hatched: 100 }, daily: { day: 4, last: 20800, claimed: [0, 1, 2, 3] }, spin: { spins: 3, nextAt: 0 }, secrets: ['garden:chest', 'garden:pot'], boost: 0, video: { 'crystal-ant': 3 }, guide: 4 }
  const p = R.readProfile(old, 1_800_000_000_000)
  for (const k of ['cookies', 'level', 'ants', 'up', 'own', 'wear', 'index', 'daily', 'secrets', 'video', 'guide']) assert.deepEqual(p[k], old[k], k)
  for (const k of Object.keys(old.stats)) assert.equal(p.stats[k], old.stats[k])
  assert.equal(R.power(p), 1010)
  assert.deepEqual(p.zones, ['garden'])
  assert.deepEqual(R.readProfile(structuredClone(p), 1_800_000_000_000), p, 'and again')
  const g = room()
  const a = g.join('a', old)
  assert.ok(a.profile.cookies >= old.cookies)
  assert.equal(R.currentQuest(a.profile).type, 'gate')
})
test('a version 2 save survives storing and loading unchanged', () => {
  const g = room()
  const a = g.join('a', strong({ sp: [{ u: 3, k: 'galaxy', s: 2, l: 1 }], team: [3], items: { dew: 2 }, foes: { spider: 1 }, pity: { play: [3, 9] } }))
  g.wait(2)
  const p = JSON.parse(JSON.stringify(a.profile))
  const q = R.readProfile(structuredClone(p), g.now())
  assert.deepEqual(JSON.parse(JSON.stringify(q)), p)
})
test('empty zones stand still, and six full colonies in six zones run fast enough', () => {
  const g = room()
  for (let i = 0; i < 6; i++) {
    const p = g.join(`p${i}`, strong())
    g.sim.enter(p, ZONES[i + 1].id, { x: 0, y: 0, z: 0, yaw: 0 })
  }
  const t0 = performance.now()
  g.wait(30)
  const each = (performance.now() - t0) / 600
  assert.ok(each < 5, `${each.toFixed(2)} ms a tick`)
  const beds = g.sim.zone('beds')
  const foe = [...beds.foes.values()][1]
  const p0 = g.sim.players.get('p0')
  g.sim.enter(p0, 'garden', g.sim.homeSpot(p0.plot))
  const at = [foe.x, foe.z]
  g.wait(20)
  assert.deepEqual([foe.x, foe.z], at)
})
test('every drink, food and special ant is worth something', () => {
  for (const d of Object.values(DRINKS)) assert.ok(d.speed || d.lift || d.attack || d.luck || d.teams || d.hearts || d.warm || d.glow)
  for (const a of Object.values(ANTS)) assert.ok(a.lift > a.takes)
  assert.ok(walkable(AREAS.garden, 0, 0, 50, 0))
})
