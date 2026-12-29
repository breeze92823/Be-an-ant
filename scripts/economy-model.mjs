// Plays the real rules (src/game) from the first crumb to the Royal Feast, with a rough picture of a player: how
// long trips, walks and fights take. economy.mjs prints it, test/economy.test.mjs holds it to the targets.
import { ANTS, AREAS, DRINKS, EGG_LIST, FOODS, GATES, GOLDEN, HAUL, MOVE, TREAT, UPGRADES, ZONES } from '../src/game/data.js'
import * as J from '../src/game/journey.js'
import * as R from '../src/game/rules.js'

// pace = part of the time they move with purpose, extra = s lost per trip, share = of the zone's food (others are
// there too), treats / spins / tasks = how much of the side things they do, session = h a day, fight = part of a fight spent biting.
export const PLAYERS = {
  slow: { pace: 0.33, extra: 14, share: 0.25, treats: 0.3, spins: 0.4, tasks: 0.4, session: 0.8, fight: 0.4, drinks: 0.1 },
  average: { pace: 0.6, extra: 7, share: 0.5, treats: 0.5, spins: 0.7, tasks: 0.7, session: 1.5, fight: 0.55, drinks: 0.3 },
  strong: { pace: 0.85, extra: 3.5, share: 0.8, treats: 0.9, spins: 1, tasks: 1, session: 4, fight: 0.75, drinks: 0.8 },
}
export const TARGETS = { beds: 0.1, picnic: 0.2, roots: 0.37, pond: 0.75, blossom: 1.3, shed: 2.7, porch: 4, living: 6, play: 8.5, laundry: 12, attic: 17, kitchen: 20, fridge: 25, feast: 33 }

function rng(seed) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
const YARD_WAY = { leaf: 19, crumb: 18, seed: 24, acorn: 32, berry: 38, mushroom: 45, donut: 50, cheese: 55 }

export function play(kind, { hours = 90, seed = 77 } = {}) {
  const { pace, extra, share, treats, spins, tasks, session, fight, drinks } = PLAYERS[kind]
  const rand = rng(seed)
  const p = R.newProfile(0)
  let t = 0 // s of play
  let away = 0 // s not playing, for clocks
  let sessionEnd = session * 3600
  const clock = () => (t + away) * 1000
  const marks = {}
  const news = [0] // times at which something new happened
  const mark = (k) => {
    if (marks[k] !== undefined) return
    marks[k] = t / 3600
    news.push(t)
  }
  const ready = {}
  for (const z of ZONES) for (const f of z.foods) ready[f] = new Array(Math.max(1, Math.round(FOODS[f].count * share))).fill(0)
  const goldAt = {}
  let treatAt = TREAT.first
  let teams = []
  let here = 'garden'
  let fightAt = 0
  let drinkAt = 0
  let quests = 0
  let pagesAt = 0
  let pickAt = 0

  const settle = () => {
    const done = R.settleQuests(p, clock())
    if (done.length) news.push(t)
    quests += done.length
  }
  const income = () => R.power(p)
  const move = (d, k = 1) => d / (MOVE.run * 0.8 * R.speedBonus(p) * pace * k)
  const go = (zone) => {
    if (zone !== here) t += 14 + move(40) // by Burrow, with the way to it
    here = zone
  }
  const liftTeam = () => ({ self: 1, plain: R.plainAnts(p) - teams.reduce((n, h) => n + h.crew.plain, 0), sp: J.teamOf(p).filter((a) => !teams.some((h) => h.crew.sp.includes(a.u))).map((a) => ({ u: a.u, lift: R.antLift(a) })) })
  const arrive = (l) => {
    R.questEvent(p, { deliver: l.f, kg: l.kg, cookies: l.value, golden: l.golden })
    const r = R.deliver(p, { type: l.f, kg: l.kg, value: l.value, zone: l.zone, golden: l.golden }, clock())
    J.taskEvent(p, { kg: l.kg, pieces: 1, golden: l.golden ? 1 : 0 })
    if (r.discovered) mark(`food ${l.f}`)
    if (r.levels) mark(`level ${p.level}`)
  }

  while (t < hours * 3600) {
    // A session ends; the next one is a day later.
    if (t > sessionEnd) {
      sessionEnd = t + session * 3600
      p.seen = clock()
      away += Math.max(0, 24 - session) * 3600
      J.settleAway(p, clock())
      J.collectAway(p)
      R.rollDaily(p, clock())
      for (let i = 0; i < 7; i++) R.claimDaily(p, i, clock())
      teams = []
    }
    J.rollTasks(p, clock())
    J.settleBrews(p, clock())
    for (const h of teams.filter((x) => x.end <= t)) arrive(h)
    teams = teams.filter((x) => x.end > t)
    settle()

    // --- The best piece in the zone that pays best ---
    const crew = liftTeam()
    let best = null
    for (const id of p.zones) {
      const z = AREAS[id]
      const harvest = R.harvestZone(p, clock()) === id ? 1.6 : 1
      for (const f of z.foods) {
        const slot = ready[f].findIndex((x) => x <= t)
        if (slot < 0) continue
        const kg = f === 'crumb' && p.stats.delivered === 0 ? 4.6 : R.rollKg(f, rand)
        const plan = R.liftPlan(p, { kg, crew, carrying: false, teams: teams.length })
        if (!plan.how) continue
        const way = id === 'garden' ? YARD_WAY[f] : 44
        const time = (plan.how === 'team' ? move(26) + extra * 0.6 + 3 : move(way) * 2.2 + extra) + (id === here ? 0 : 8)
        const wanted = R.currentQuest(p).food === f || R.currentSide(p).food === f ? 4 : 1 // the arrow leads there
        const score = (R.foodValue(f, kg) * harvest * wanted) / time
        if (!best || score > best.score) best = { f, kg, crew: plan.crew, how: plan.how, slot, score, zone: id, way, value: R.foodValue(f, kg), golden: 0 }
      }
    }
    if (!best) t += 1.5
    else {
      go(best.zone)
      ready[best.f][best.slot] = t + FOODS[best.f].respawn
      const look = Math.max(0, 11 - t / 30)
      const hold = 1.2 + Math.min(0.7, best.kg / 700)
      if (best.how === 'team') {
        t += move(26) + extra * 0.6 + hold + look
        teams.push({ ...best, end: t + HAUL.gather + (best.way * 1.15) / R.haulSpeed(p) })
      } else {
        t += move(best.way) + move(best.way * 1.1, R.loadSpeed(best.kg, R.power(p))) + extra + hold + look
        arrive(best)
      }
      // Golden food now and then.
      if (rand() < 0.012 * pace * R.goldenBonus(p)) arrive({ ...best, value: best.value * GOLDEN.value, golden: 1 })
    }

    // --- Side things ---
    if (t > treatAt && here === 'garden') {
      treatAt = t + TREAT.every + 40
      if (rand() < treats) {
        const got = R.treatValue(R.treatKg(income()), 1)
        R.earnCookies(p, got, 0)
        R.earnXp(p, got)
        R.questEvent(p, { treat: 1 })
        J.taskEvent(p, { treat: 1 })
        t += 14
      }
    } else if (t > treatAt && R.currentQuest(p).type === 'treat') {
      treatAt = t + TREAT.every
      R.questEvent(p, { treat: 1 })
      t += 60
    }
    for (const f of Object.keys(p.index)) if (!p.index[f].c && t > 300) R.claimIndex(p, f, clock())
    if (t > pagesAt) for (const page of J.pagesOf(p)) if (page.have >= page.need && !p.pages.includes(page.id)) J.claimPage(p, page.id, clock())
    if (t > pagesAt) pagesAt = t + 60
    if (p.zones.length > 1 && t > pickAt) {
      pickAt = t + 75 / pace
      t += 3
      R.questEvent(p, { pick: 1 })
      J.taskEvent(p, { pick: 1 })
      if (R.currentSide(p).type === 'foe' && rand() < 0.4) {
        t += 25
        R.questEvent(p, { foe: 1 })
        J.taskEvent(p, { foe: 1 })
      }
    }
    for (let i = 0; i < 3; i++) if (p.tasks.list[i]?.have >= p.tasks.list[i]?.n && rand() < tasks) J.claimTask(p, i, clock())
    J.claimTask(p, 'week', clock())
    R.accrueSpins(p, clock())
    while (p.spin.spins > 0 && t > 240) {
      if (rand() < spins) R.spin(p, rand(), clock())
      else p.spin.spins--
      t += 5
    }
    if (R.currentQuest(p).type === 'golden' && rand() < 0.05) R.questEvent(p, { golden: 1 })

    // --- Drinks: found, made and drunk now and then ---
    if (p.zones.includes('beds') && t > drinkAt) {
      drinkAt = t + 600 + 900 * (1 - drinks)
      if (rand() < drinks || R.currentQuest(p).type === 'drink') {
        t += 45
        for (const d of ['sugar', 'shake', 'chili', 'lucky']) {
          const known = Object.keys(DRINKS[d].needs).every((i) => p.zones.includes('picnic') || i === 'gcrumb' || i === 'clover')
          if (!known) continue
          mark(`drink ${d}`)
          if (d === 'sugar' || rand() < drinks) p.fx[d] = DRINKS[d].min * 60000
          p.stats.crafted++
        }
        R.questEvent(p, { drink: 1 })
      }
    }
    if (best) J.tickDrinks(p, 14000)

    // --- Guards: worth trying from about two thirds of their power ---
    if (t > fightAt) {
      for (const id of p.zones) {
        const g = AREAS[id].guard
        if (!g || p.foes[g.kind]) continue
        const attack = R.power(p) * R.attackBonus(p)
        if (attack < g.power * 0.7) continue
        go(id)
        t += 20 + (g.power * 12) / attack / fight
        J.foePrize(p, g.kind, id, true, rand, clock())
        J.taskEvent(p, { foe: 1 })
        mark(`guard ${g.kind}`)
        fightAt = t + 60
        break
      }
    }
    // --- Gates ---
    for (const id of [...p.zones]) for (const g of GATES[id]) {
      if (g.link.shortcut || !J.openGate(p, g.link.id, g.side).ok) continue
      go(id)
      t += 28
      mark(`gate ${g.link.id}`)
      if (J.enterZone(p, g.other.zone)) mark(g.other.zone)
      p.burrows.push(g.other.zone)
      here = g.other.zone
      settle()
    }
    // --- The end ---
    if (p.zones.includes('fridge') && R.power(p) >= FOODS.feast.kg[0]) {
      t += 420 / R.speedBonus(p) / pace
      arrive({ f: 'feast', kg: FOODS.feast.kg[0], value: FOODS.feast.reward, zone: 'fridge' })
      mark('feast')
      break
    }

    // --- Spending: whatever brings the most lift for its price; a walk home for ants, a walk to an egg ---
    const egg = [...EGG_LIST].reverse().find((e) => p.zones.includes(e.zone))
    let walked = false
    for (let guard = 0; guard < 40; guard++) {
      settle()
      const each = R.antKg(p)
      const options = []
      const batch = Math.max(1, Math.ceil(p.ants / 8))
      if (p.ants < R.antLimit(p.level)) {
        const n = Math.min(batch, R.antLimit(p.level) - p.ants)
        let cost = 0
        for (let i = 0; i < n; i++) cost += R.antCost(p.ants + i)
        options.push({ cost, gain: n * each * 2, do: () => { for (let i = 0; i < n; i++) R.hatch(p); if (!walked) t += here === 'garden' ? 8 : 30; walked = true; t += n * 0.5; here = 'garden' } })
      }
      for (const [id, u] of Object.entries(UPGRADES)) {
        const l = p.up[id]
        if (l < u.cost.length) options.push({ cost: u.cost[l], gain: R.power(p) * (id === 'strength' ? 1 / R.strength(p) : id === 'speed' ? 0.03 : 0.16), do: () => { R.buyUpgrade(p, id, l + 1); R.questEvent(p, { buy: 1 }); t += 4; news.push(t) } })
      }
      if (egg) {
        // What an average hatch would add, once the team is full.
        const used = J.teamOf(p)
        const level = EGG_LIST.find((e) => e.id === egg.id).level
        const mean = used.length ? used.reduce((n, a) => n + R.antLift(a) / ANTS[a.k].takes, 0) / used.length : 1
        const gain = Math.max(0.05, level * 1.16 - mean) * 2.9 * each * (R.plainAnts(p) >= 2 || level * 1.16 > mean ? 1 : 0.3)
        options.push({
          cost: egg.price, gain, do: () => {
            if (p.sp.length > 90) for (const a of [...p.sp].sort((x, y) => R.antLift(x) / ANTS[x.k].takes - R.antLift(y) / ANTS[y.k].takes).slice(0, 60)) if (!p.team.includes(a.u)) J.release(p, a.u)
            const r = J.hatchEgg(p, egg.id, 1, p.stats.eggs, rand)
            if (!r.ok) return
            for (const a of r.ants) if (a.fresh) mark(`ant ${a.k}`)
            J.taskEvent(p, { egg: 1 })
            for (const a of [...p.sp]) {
              const same = J.fusable(p, a).slice(0, 3)
              if (same.length === 3) J.fuse(p, same.map((x) => x.u))
            }
            J.equipBest(p)
            t += walked ? 3 : 12
            walked = true
          },
        })
      }
      if (R.currentQuest(p).type === 'egg' && egg && p.cookies >= egg.price) options.forEach((o) => { if (o.cost === egg.price) o.gain = 1e9 })
      options.sort((a, b) => b.gain / b.cost - a.gain / a.cost)
      if (!options.length || options[0].cost > p.cookies) break
      options[0].do()
    }
    for (const n of [1, 3, 8, 20, 50, 100]) if (p.ants >= n) mark(`${n} ants`)
  }
  // The longest time with nothing new, in the first hour and later (minutes).
  const gap = (from, to) => {
    const list = [from, ...news.filter((x) => x > from && x < to), Math.min(to, t)].sort((a, b) => a - b)
    return list.reduce((m, x, i) => (i && x - list[i - 1] > m[0] ? [x - list[i - 1], list[i - 1]] : m), [0, 0])
  }
  const end = marks.feast ? marks.feast * 3600 : t
  return { marks, gapEarly: gap(0, 3600)[0] / 60, gapLate: gap(3600, end)[0] / 60, gapLateAt: gap(3600, end)[1] / 3600, level: p.level, ants: p.ants, power: Math.round(R.power(p)), eggs: p.stats.eggs, awayPart: p.stats.away / Math.max(1, p.stats.earned), days: Math.ceil(t / 3600 / session), up: { ...p.up } }
}
