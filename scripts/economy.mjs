// Plays the real rules (src/game) with three kinds of player and prints when each food, level and ant count
// is reached. `npm run economy`. Tune game/data.js, run again.
import { COLONY, FOODS, FOOD_IDS, HAUL, MOVE, TREAT, UPGRADES, COSMETICS } from '../src/game/data.js'
import * as R from '../src/game/rules.js'

const PLAYERS = {
  // pace = how much of the time they move with purpose, extra = s lost per trip, share = of the shared heavy food
  weak: { pace: 0.42, extra: 11, share: 0.25, treats: 0.3, spins: 0.4 },
  average: { pace: 0.58, extra: 7, share: 0.4, treats: 0.6, spins: 0.7 },
  strong: { pace: 0.8, extra: 4, share: 0.65, treats: 0.95, spins: 1 },
}
const DIST = { leaf: 19, crumb: 18, seed: 24, acorn: 32, berry: 38, mushroom: 45, donut: 50, cheese: 55 }
const HOP = 24 // m from one piece to the next, when a team takes the last one home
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
  let teams = [] // on their way: { f, kg, ants, end }
  while (t < hours * 3600) {
    const now = t * 1000
    if (R.utcDay(now) !== day && t > 300) {
      day = R.utcDay(now)
      R.rollDaily(p, now)
      for (let i = 0; i < 7; i++) R.claimDaily(p, i, now)
    }
    // Teams that are home by now have paid; then the best piece around for whoever is free.
    const total = R.power(p)
    const S = R.strength(p)
    const arrive = (l) => {
      R.questEvent(p, { deliver: l.f, kg: l.kg, cookies: R.foodValue(l.f, l.kg) })
      R.deliver(p, { type: l.f, kg: l.kg, value: R.foodValue(l.f, l.kg) }, t * 1000)
      mark(`first ${l.f}`)
    }
    for (const h of teams.filter((x) => x.end <= t)) arrive(h)
    teams = teams.filter((x) => x.end > t)
    const free = 1 + p.ants - teams.reduce((n, h) => n + h.ants, 0)
    let best = null
    {
      for (const f of FOOD_IDS) {
        const slot = ready[f].findIndex((x) => x <= t)
        if (slot < 0) continue
        const kg = f === 'crumb' && p.stats.delivered === 0 ? 4.6 : R.rollKg(f, rand)
        const ants = R.antsFor(kg, S)
        const plan = R.liftPlan(p, { need: ants, free, carrying: false, busy: false, teams: teams.length })
        if (!plan.how) continue
        const score = R.foodValue(f, kg) / (plan.how === 'team' ? HOP + 20 : DIST[f] * 2 + 30)
        if (!best || score > best.score) best = { f, kg, ants, slot, score, how: plan.how }
      }
    }
    const v = MOVE.run * 0.8 * R.speedBonus(p) * pace
    const look = Math.max(0, 14 - t / 25) // a new player looks around first
    if (!best) t += 1
    else {
      ready[best.f][best.slot] = t + FOODS[best.f].respawn
      const far = DIST[best.f]
      if (best.how === 'team') {
        // On to the next piece while the ants walk.
        t += HOP / v + extra / 2 + 1.1 + look
        teams.push({ ...best, end: t + HAUL.gather + (far * 1.1) / R.haulSpeed(p) })
      } else {
        t += far / v + far / (v * R.loadSpeed(best.ants, 1 + p.ants)) + extra + 1.1 + look
        arrive(best)
      }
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
    // Hatching needs a walk back to the nest, so it waits until a few are affordable.
    const batch = Math.min(Math.max(1, Math.ceil(p.ants / 8)), R.antLimit(p.level) - p.ants)
    let cost = 0
    for (let i = 0; i < batch; i++) cost += R.antCost(p.ants + i)
    const atNest = batch > 0 && p.cookies >= cost
    if (atNest && best?.how === 'team') t += (2 * HOP) / v
    // Spending: ants first while they are cheap, then whichever costs least against what it brings.
    for (let guard = 0; guard < 60; guard++) {
      R.settleQuests(p, t * 1000)
      const options = []
      if (atNest && p.ants < R.antLimit(p.level)) options.push({ cost: R.antCost(p.ants), gain: S / total, do: () => R.hatch(p) })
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
