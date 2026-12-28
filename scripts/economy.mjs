// Plays the real rules (src/game) with three kinds of player and prints when each food, level and ant count
// is reached. `npm run economy`. Tune game/data.js, run again.
import { COLONY, FOODS, FOOD_IDS, MOVE, TREAT, UPGRADES, COSMETICS } from '../src/game/data.js'
import * as R from '../src/game/rules.js'

const PLAYERS = {
  // pace = how much of the time they move with purpose, extra = s lost per trip, share = of the shared heavy food
  weak: { pace: 0.42, extra: 11, share: 0.25, treats: 0.3, spins: 0.4 },
  average: { pace: 0.58, extra: 7, share: 0.4, treats: 0.6, spins: 0.7 },
  strong: { pace: 0.8, extra: 4, share: 0.65, treats: 0.95, spins: 1 },
}
const DIST = { leaf: 19, crumb: 18, seed: 24, acorn: 32, berry: 38, mushroom: 45, donut: 50, cheese: 55 }
const COSMETIC_TOTAL = Object.values(COSMETICS).reduce((n, s) => n + Object.values(s.items).reduce((m, i) => m + (i.price > 0 ? i.price : 0), 0), 0)

function rng(seed) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

function play({ pace, extra, share, treats, spins }, hours) {
  const rand = rng(77)
  const p = R.newProfile(0)
  let t = 0 // s
  let treatAt = TREAT.first
  let day = -1
  const marks = {}
  const mark = (k) => (marks[k] ??= t)
  const ready = {} // times at which each of this player's shares of a food type is back
  for (const f of FOOD_IDS) ready[f] = new Array(Math.max(1, Math.round(FOODS[f].count * share))).fill(0)
  let bought = 0
  while (t < hours * 3600) {
    const now = t * 1000
    if (R.utcDay(now) !== day && t > 300) {
      day = R.utcDay(now)
      R.rollDaily(p, now)
      for (let i = 0; i < 7; i++) R.claimDaily(p, i, now)
    }
    // One trip: fill the hands with the best that is around.
    const total = R.power(p)
    const S = R.strength(p)
    let free = 1 + p.ants
    const loads = []
    let far = 0
    for (let k = 0; k < R.maxLoads(p); k++) {
      let best = null
      for (const f of FOOD_IDS) {
        const slot = ready[f].findIndex((x) => x <= t)
        if (slot < 0) continue
        const kg = f === 'crumb' && p.stats.delivered === 0 ? 4.6 : R.rollKg(f, rand)
        const ants = R.antsFor(kg, S)
        if (ants > free) continue
        const score = R.foodValue(f, kg) / (DIST[f] * 2 + 30)
        if (!best || score > best.score) best = { f, kg, ants, slot, score }
      }
      if (!best) break
      ready[best.f][best.slot] = t + FOODS[best.f].respawn
      free -= best.ants
      far = Math.max(far, DIST[best.f]) + k * 6
      loads.push(best)
    }
    const v = MOVE.run * 0.8 * R.speedBonus(p) * pace
    t += far / v + far / (v * R.loadSpeed(loads.reduce((n, l) => n + l.kg, 0), total)) + extra + loads.length * 1.1 + Math.max(0, 14 - t / 25) // a new player looks around first
    for (const l of loads) {
      R.questEvent(p, { deliver: l.f, kg: l.kg, cookies: R.foodValue(l.f, l.kg) })
      R.deliver(p, { type: l.f, kg: l.kg, value: R.foodValue(l.f, l.kg) }, t * 1000)
      mark(`first ${l.f}`)
    }
    R.settleQuests(p, t * 1000)
    if (t > treatAt) {
      treatAt = t + TREAT.every + 40
      if (rand() < treats) {
        const kg = R.treatKg(total)
        const got = R.treatValue(kg, 1)
        R.earnCookies(p, got, 0)
        R.earnXp(p, got)
        R.questEvent(p, { treat: 1 })
        t += 12
      }
    }
    if (t > 300) for (const f of FOOD_IDS) R.claimIndex(p, f, t * 1000)
    R.accrueSpins(p, t * 1000)
    while (p.spin.spins > 0 && t > 240) {
      if (rand() < spins) R.spin(p, rand(), t * 1000)
      else p.spin.spins--
      t += 5
    }
    // Spending: ants first while they are cheap, then whichever costs least against what it brings.
    for (let guard = 0; guard < 60; guard++) {
      R.settleQuests(p, t * 1000)
      const options = []
      if (p.ants < R.antLimit(p.level)) options.push({ cost: R.antCost(p.ants), gain: S / total, do: () => R.hatch(p) })
      for (const [id, u] of Object.entries(UPGRADES)) {
        const l = p.up[id]
        if (l >= u.cost.length) continue
        const gain = id === 'strength' ? 1 / S : id === 'speed' ? 0.03 : 0.3
        options.push({ cost: u.cost[l], gain, do: () => (R.buyUpgrade(p, id, l + 1), R.questEvent(p, { buy: 1 })) })
      }
      options.sort((a, b) => a.cost / a.gain - b.cost / b.gain)
      if (!options.length) break
      if (options[0].cost > p.cookies) break
      options[0].do()
      t += 2.5
      for (const n of [1, 3, 8, 20, 50, 100]) if (p.ants >= n) mark(`${n} ants`)
    }
    for (const n of [2, 5, 10, 15, 20, 25]) if (p.level >= n) mark(`level ${n}`)
    if (Object.values(p.up).every((l, i) => l >= Object.values(UPGRADES)[i].cost.length)) mark('all upgrades')
    if (marks['level 25'] && marks['100 ants'] && marks['all upgrades'] && p.cookies - bought > COSMETIC_TOTAL) {
      mark('everything')
      break
    }
  }
  return marks
}

const fmt = (s) => (s === undefined ? '-' : s < 3600 ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s` : `${(s / 3600).toFixed(1)}h`)
const runs = Object.fromEntries(Object.entries(PLAYERS).map(([k, v]) => [k, play(v, 90)]))
const rows = ['first crumb', '1 ants', '3 ants', 'level 2', '8 ants', 'first seed', 'first acorn', 'level 5', '20 ants', 'first berry', 'level 10', 'first mushroom', '50 ants', 'first donut', 'level 15', 'first cheese', 'level 20', '100 ants', 'level 25', 'all upgrades', 'everything']
console.log(`${'milestone'.padEnd(16)}${Object.keys(runs).map((k) => k.padStart(10)).join('')}`)
for (const r of rows) console.log(r.padEnd(16) + Object.values(runs).map((m) => fmt(m[r]).padStart(10)).join(''))
console.log(`\nants to 100 cost ${Math.round(Array.from({ length: 100 }, (_, i) => R.antCost(i)).reduce((a, b) => a + b)).toLocaleString()}, XP to ${COLONY.maxLevel} is ${Array.from({ length: COLONY.maxLevel - 1 }, (_, i) => R.xpNeed(i + 1)).reduce((a, b) => a + b).toLocaleString()}, cosmetics ${COSMETIC_TOTAL.toLocaleString()}`)
