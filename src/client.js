// The game as the player sees it: turns the server's messages into views, finds what the player can do right
// now (carry, hatch, help lift, look inside), and gives every action its reaction at once, before the server
// has answered. No rules are decided here: game/sim.js (offline) or the server does that.
import { AREA, COARSE_POINTER, NET } from './config.js'
import { ANTS, FIGHT, FOODS, GOLDEN, ITEMS, LINK, RARITY, REACH, TALENTS, TREAT } from './game/data.js'
import * as R from './game/rules.js'
import * as J from './game/journey.js'
import { BURROW, burrowMouth, routeHome } from './game/route.js'
import { here, ground } from './area.js'
import { createJourney } from './journey.js'
import { inputState } from './input.js'
import { player, resetPlayer, setSpawn } from './player.js'
import { addShake, pullBack, pushIn, setColony, syncYawToPlayer } from './camera.js'
import { DOING, PlayerView } from './players.js'
import { ICON, icon, kg, short } from './ui/icons.js'
import { esc } from './ui/labels.js'
import { foodPicture } from './ui/thumb.js'
import { COSMETICS } from './game/data.js'

const NO_TEXT = {
  gone: 'Somebody was faster!', far: 'Too far away', hands: 'Your hands are full. Deliver first!', limit: 'The nest is full. Level it up!',
  max: 'That is the maximum!', video: 'That video did not count. Try again later', none: 'No spins left', busy: 'Your ants are busy. They will be back soon!', claimed: 'Already claimed', locked: 'Not yet!',
  out: 'Your ants are out carrying. Wait until they are back', kept: 'It is locked or in the team', items: 'Some ingredients are missing', slots: 'The pot is busy', stack: 'That is the most it can last', room: 'Your ant room is full', unlike: 'Only three of a kind can fuse',
}
const CONFETTI = ['#ff4b5c', '#ffd23f', '#3d9bff', '#7be04a', '#ff7ac6', '#b06bff']
const DIRT = ['#8d5a35', '#6b3d20', '#a5683a']
const GRASS = ['#6fdc4a', '#9be84f', '#3faa2a']
const LIFT_HOLD = 0.4

export function createClient(o) {
  const { scene, camera, plots, foods, swarm, hud, fx, fly, audio, labels, arrow, life, treat, touch } = o
  const views = new Map() // the players in this zone
  const roster = new Map() // everybody in the room: id -> info
  const S = {
    id: null, plot: null, me: null, views, offset: 0, treatAt: 0, knobs: {}, link: null,
    pending: new Map(), // food id -> what was guessed (a lift the server has not confirmed)
    sentAt: 0, arrived: 0,
  }
  const serverNow = () => Date.now() + S.offset
  const mine = () => views.get(S.id)
  const send = (type, msg) => S.link?.send(type, msg)
  const quiet = (v) => (v ? Math.max(0, 1 - Math.hypot(v.state.x - player.position.x, v.state.z - player.position.z) / 55) : 1)

  const yard = () => here.area.plots.length > 0
  const talentText = (t) => `${TALENTS[t].name}: ${TALENTS[t].text}`
  let time = 1 // slow motion
  let slowFor = 0
  let stop = 0
  const journey = createJourney({
    ...o, S, send, mine, serverNow, views,
    enter: (m) => enterZone(m),
    say: hud.say,
    pose: () => sendPose(true),
    slow: (sec) => (slowFor = sec),
    freezeFrame: (sec) => (stop = Math.max(stop, sec)),
    freeKg: () => freeKg(),
    nameOf: (id) => esc(roster.get(id)?.name || 'An ant'),
    talentText,
    poorCard: (price, what) => poorCard(price, what),
    teach: () => o.windows().teach(),
  })

  // --- Views ---------------------------------------------------------------------------------------
  function addPlayer(info) {
    const v = new PlayerView(scene, swarm, info, info.id === S.id)
    v.tag = labels.make('name')
    v.tag.near = 14
    v.tag.far = 60
    v.setCap(o.followers())
    v.onPortrait = (c) => plots.setPortrait(info.plot, c)
    if (v.parts) plots.setPortrait(info.plot, v.parts.portrait)
    views.set(info.id, v)
    for (const l of info.loads) v.colony.addLoad(loadView(l), { x: v.state.x, y: v.state.y, z: v.state.z })
    for (const h of info.hauls) if (h.zone === here.area.id) v.colony.addHaul(loadView(h.load), wayOf(h), { x: h.points[0], z: h.points[1] }, serverNow())
    if (info.id === S.id) S.away = info.hauls.filter((h) => h.zone !== here.area.id).map((h) => ({ ...h.load, end: h.at + 700 + (h.length / h.speed) * 1000 }))
    drawTag(v)
  }
  function removePlayer(id) {
    const v = views.get(id)
    if (!v) return
    views.delete(id)
    labels.drop(v.tag)
    v.dispose()
  }
  const loadView = (l) => ({ id: l.id, type: l.type, kg: l.kg, golden: l.golden, value: l.value, ants: l.ants, sp: l.sp, how: l.how, zone: l.zone, radius: R.foodSize(l.type, l.kg) })
  // Everything of the zone the player has come to (also after a reconnect).
  function enterZone(m) {
    for (const id of [...views.keys()]) removePlayer(id)
    S.pending.clear()
    foods.clear()
    journey.show(m)
    for (const f of m.foods) foods.add(f, 9)
    for (const p of m.here ?? m.players.filter((q) => q.zone === m.area)) {
      roster.set(p.id, p)
      addPlayer(p)
    }
    if (yard()) for (const p of roster.values()) plots.set(p.plot, p)
    S.arrived++
    refresh()
  }
  const wayOf = ({ points, length, at, speed }) => ({ points, length, at, speed })
  function drawTag(v) {
    const value = v.colony.loads.reduce((n, l) => n + l.value, 0)
    const html = `${v.talk ? `<span class="talk">${esc(v.talk)}</span>` : ''}<span class="who">${esc(v.info.name || 'Ant')}</span>${value ? `<span class="plus">+${short(value)}${icon('cookie')}</span>` : ''}`
    if (v.tag.last !== html) v.tag.el.innerHTML = v.tag.last = html
  }
  function talk(v, text, seconds) {
    v.talk = text
    v.talkFor = seconds
    drawTag(v)
  }

  // --- Reactions --------------------------------------------------------------------------------------
  function liftEffects(v, item) {
    const loud = quiet(v)
    v.hero.bump(-0.7)
    const y0 = ground(item.x, item.z)
    fx.burst({ x: item.x, y: y0 + 0.3, z: item.z, n: 9 + item.size * 5, colors: [...DIRT, ...GRASS], shape: 'leaf', speed: 3 + item.size * 1.6, up: 5 + item.size, gravity: 16, size: 0.3 + item.size * 0.09, life: 0.8, spin: 7, spread: item.size * 0.7 })
    fx.burst({ x: item.x, y: y0 + 0.2, z: item.z, n: 7, colors: ['#e8d3b0'], shape: 'puff', speed: 3 + item.size, up: 1.2, size: 0.8 + item.size * 0.35, life: 0.6, drag: 3, spread: item.size * 0.6 })
    audio.play('pop', { vol: 0.9 * loud, rate: 1.25 - Math.min(0.55, item.size * 0.11) })
    if (v.local) {
      pushIn(1)
      if (item.golden) audio.play('golden', { vol: 0.8, vary: 0 })
      else if (FOODS[item.type].rarity !== 'common') audio.play('rare', { vol: 0.5, vary: 0 })
    }
  }
  // Where food is handed over here: the player's mound, or the zone's Burrow.
  function homeOf(v) {
    if (yard()) return Object.assign(plots.plots[v.info.plot], { y: 0 })
    const m = burrowMouth(here.area)
    return { mound: { x: here.area.burrow.x + (m.x - here.area.burrow.x) * 0.6, z: here.area.burrow.z + (m.z - here.area.burrow.z) * 0.6 }, y: ground(m.x, m.z), level: 1, i: -1 }
  }
  // Loads leave the ants, arc into the mound, and the mound gulps.
  function flyHome(v, loads, onAll, team = false) {
    const p = homeOf(v)
    let left = loads.length
    loads.forEach((l, i) => {
      const seen = v.colony.removeLoad(l.id)
      if (!seen) {
        if (--left === 0) onAll?.()
        return
      }
      foods.fly(seen, { x: p.mound.x, y: p.y + 1.2 + p.level * 0.12, z: p.mound.z }, () => {
        const loud = quiet(v)
        if (yard()) plots.gulp(p.i, 0.3 + seen.radius * 0.18)
        fx.burst({ x: p.mound.x, y: p.y + 1.6 + p.level * 0.1, z: p.mound.z, n: 12, colors: DIRT, shape: 'disc', speed: 5, up: 7, gravity: 20, size: 0.28, life: 0.8, spread: 1 })
        fx.burst({ x: p.mound.x, y: p.y + 1.2, z: p.mound.z, n: 6, colors: ['#e8c9a0'], shape: 'puff', speed: 5, up: 2, size: 1.5, life: 0.6, drag: 3, spread: 1.6 })
        audio.play('gulp', { vol: 0.85 * loud, rate: 1.2 - Math.min(0.5, seen.radius * 0.1) })
        if (v.local) addShake((0.12 + seen.radius * 0.08) * loud)
        if (--left === 0) onAll?.()
      }, i * 0.13)
    })
    drawTag(v)
    if (!team) v.hero.bump(0.5)
  }
  function payOut(x, y, z, amount) {
    if (amount <= 0) return
    hud.holdCookies(amount)
    const n = Math.min(14, 3 + Math.floor(Math.log2(amount + 1)))
    if (!fly.from(camera, x, y, z, amount, n)) hud.landCookies(amount)
  }
  function levelShow(v, level) {
    const loud = quiet(v)
    if (!yard()) {
      // Far from home: the news, and a little shower where the player stands.
      const s = v.state
      audio.play('level', { vol: 0.9 * loud, vary: 0 })
      fx.burst({ x: s.x, y: s.y + 3, z: s.z, n: 40, colors: CONFETTI, shape: 'paper', speed: 6, up: 12, gravity: 13, size: 0.42, life: 2, drag: 1.1, spin: 9 })
      if (v.local) levelNews(level)
      return
    }
    const p = plots.plots[v.info.plot]
    plots.levelUp(p.i, level)
    audio.play('level', { vol: 0.9 * loud, vary: 0 })
    for (let i = 0; i < 3; i++) {
      setTimeout(() => fx.burst({ x: p.mound.x + (i - 1) * 3, y: 3, z: p.mound.z + 1, n: 26, colors: CONFETTI, shape: 'paper', speed: 6, up: 13, gravity: 13, size: 0.42, life: 2, drag: 1.1, spin: 9 }), i * 170)
    }
    if (v.local) {
      pullBack(2.4, 9)
      audio.duck(2)
      levelNews(level)
    }
  }
  const levelNews = (level) => hud.big(`Nest level ${level}!`, level <= 25 ? `Room for ${R.antLimit(level)} ants` : level === 35 ? 'Your ants now gather for 12 hours while you are away' : 'Your nest grows more splendid')
  plots.onPop = (p, mesh) => {
    const x = p.mound.x + mesh.position.x * Math.cos(p.plot.yaw) + mesh.position.z * Math.sin(p.plot.yaw)
    const z = p.mound.z - mesh.position.x * Math.sin(p.plot.yaw) + mesh.position.z * Math.cos(p.plot.yaw)
    fx.burst({ x, y: mesh.position.y + 0.5, z, n: 5, colors: ['#fff3b0'], shape: 'star', speed: 3, up: 4, gravity: 8, size: 0.45, life: 0.6, spin: 6 })
    audio.play('pop', { vol: 0.35 * quiet(views.get(p.info?.id)), rate: 1.5 })
  }
  function hatchShow(v) {
    const p = plots.plots[v.info.plot]
    const loud = quiet(v)
    plots.hatchEgg(p.i)
    life.flash(p.nest.x, p.nest.z)
    fx.burst({ x: p.nest.x, y: 1.6, z: p.nest.z, n: 14, colors: ['#ffffff', '#f3ead8'], shape: 'petal', speed: 5, up: 8, gravity: 20, size: 0.36, life: 0.9, spin: 9 })
    fx.burst({ x: p.nest.x, y: 1.6, z: p.nest.z, n: 8, colors: ['#fff3a8'], shape: 'star', speed: 4, up: 6, gravity: 6, size: 0.5, life: 0.8, spin: 5 })
    audio.play('crack', { vol: 0.7 * loud })
    audio.play('hatch', { vol: 0.8 * loud, delay: 0.05 })
    v.colony.hatchFrom(p.nest.x, p.nest.z)
  }
  function gift(m) {
    const got = []
    if (m.cookies > 0) got.push(`+${short(m.cookies)} ${icon('cookie')}`)
    if (m.item) got.push(`${COSMETICS[m.item[0]].items[m.item[1]].name}!`)
    if (m.spins) got.push(`+${m.spins} spin`)
    for (const [i, n] of Object.entries(m.items && typeof m.items === 'object' ? m.items : {})) got.push(`${n > 1 ? `${n}x ` : ''}${ITEMS[i].name}`)
    if (m.items) hud.newItem('bag')
    if (m.from === 'pick') {
      audio.play('pop', { vol: 0.6, rate: 1.5 })
      return hud.say(`+${got.join(' ')}`, 'good')
    }
    if (m.from === 'foe') {
      if (m.guard && m.first) setTimeout(() => hud.big(m.gear ? 'Brass Gear!' : m.fuse ? 'Fuse!' : 'You got the key!', `The ${o.foeName(m.kind)} is beaten`), 500)
      audio.play(m.first ? 'rare' : 'quest', { vol: 0.8, vary: 0 })
      const h = mine()?.state
      if (h) payOut(h.x, h.y + 3, h.z, m.cookies)
      return hud.say(got.join(' '), 'gold')
    }
    if (m.from === 'fuse') {
      audio.play('rare', { vol: 0.9, vary: 0 })
      return hud.big(`${ANTS[m.ant.k].name} ${'\u2605'.repeat(m.ant.s)}`, 'Three became one, and stronger')
    }
    if (m.from === 'away') {
      audio.play('level', { vol: 0.8, vary: 0 })
      const h = mine()?.state
      if (h) payOut(h.x, h.y + 3, h.z, m.cookies)
      if (m.drinks) hud.big('Welcome back!', 'Free drinks are in your backpack')
      return hud.say(`+${short(m.cookies)} ${icon('cookie')} gathered while you were away`, 'gold')
    }
    const show = () => {
      audio.play(m.from === 'secret' ? 'secret' : m.item ? 'rare' : 'quest', { vol: 0.8, vary: 0 })
      if (m.item) hud.big(COSMETICS[m.item[0]].items[m.item[1]].name, 'New look unlocked')
      else if (got.length) hud.say(`${{ secret: 'Secret found! ', double: 'Doubled! ' }[m.from] ?? ''}${got.join(' ')}`, 'gold')
      else if (m.from === 'video' && !m.given) hud.say(`${m.have}/${m.need} videos`, 'good')
      const h = mine()?.state
      if (h) payOut(h.x, h.y + 2, h.z, m.cookies)
    }
    if (m.from === 'spin') {
      // The wheel first; the counter must not give the prize away.
      hud.holdCookies(m.cookies)
      o.windows().spinTo(m.wedge, () => {
        hud.landCookies(m.cookies)
        show()
      })
    } else show()
    if (m.from === 'video' && m.given && m.id === 'double-cookies') hud.big('2x Cookies', 'For 10 minutes')
  }
  function questsDone(quests) {
    quests.forEach((q, i) => {
      setTimeout(() => {
        audio.play('quest', { vol: 0.75, vary: 0 })
        hud.questDone()
        hud.say(`${q.side ? 'Side quest' : 'Quest'} done! +${short(q.cookies)} ${icon('cookie')}`, 'good')
        const h = mine()?.state
        if (h) fx.burst({ x: h.x, y: h.y + 2.4, z: h.z, n: 12, colors: CONFETTI, shape: 'paper', speed: 4, up: 8, gravity: 12, size: 0.35, life: 1.4, spin: 8 })
      }, 350 + i * 900)
    })
  }

  // --- Messages from the server ------------------------------------------------------------------------------
  const on = {
    welcome(m) {
      const first = !S.me
      S.offset = m.now - Date.now()
      S.id = m.id
      S.me = m.me
      S.knobs = m.knobs ?? {}
      S.treatAt = m.treatAt
      S.plot = AREA.plots[m.plot]
      roster.clear()
      for (let i = 0; i < AREA.plots.length; i++) plots.set(i, null)
      for (const p of m.players) roster.set(p.id, p)
      enterZone(m)
      if (!m.again) for (const p of m.players) if (p.id !== m.id) o.onHere?.(p)
      treat.set(m.treat)
      journey.state.hearts = m.hearts
      const at = m.players.find((p) => p.id === m.id).at
      const home = R.fromPlot(S.plot, 0.5, AREA.plotSize / 2 - 4.5)
      setSpawn(home.x, home.z, S.plot.yaw)
      if (!m.again) {
        resetPlayer({ x: at[0], y: Math.max(0.05, at[1]), z: at[2] }, at[3])
        syncYawToPlayer()
      }
      o.onKnobs(S.knobs)
      refresh()
      if (first) o.onReady?.()
      if (!m.again) o.welcomeBack?.(S.me)
    },
    area: journey.on.area,
    // Somebody comes into this zone, or leaves it for another.
    here(p) {
      roster.set(p.id, p)
      if (p.id !== S.id && !views.has(p.id)) addPlayer(p)
    },
    away: ({ id }) => id !== S.id && removePlayer(id),
    join(p) {
      if (p.id === S.id || roster.has(p.id)) return
      roster.set(p.id, p)
      plots.set(p.plot, p)
      if (p.zone === here.area.id) addPlayer(p)
      hud.say(`${esc(p.name || 'An ant')} moved in`, '')
      o.onJoin?.(p)
    },
    leave({ id }) {
      const p = roster.get(id)
      roster.delete(id)
      if (p) plots.set(p.plot, null)
      removePlayer(id)
    },
    info(p) {
      roster.set(p.id, p)
      plots.set(p.plot, p)
      const v = views.get(p.id)
      if (!v) return
      v.sync({ ...p, loads: v.info.loads, hauls: v.info.hauls })
      drawTag(v)
    },
    pos({ p }) {
      const now = performance.now() / 1000
      for (const [id, x, y, z, yaw, s, f, sent] of p) if (id !== S.id) views.get(id)?.push(now, x, y, z, yaw, s, f, sent)
    },
    food(f) {
      const it = foods.add(f, f.turned ? 9 : (serverNow() - f.at) / 1000)
      if (f.turned) {
        fx.burst({ x: f.x, y: it.y + 1.5, z: f.z, n: 20, colors: ['#ffe27a', '#ffc21a'], shape: 'star', speed: 5, up: 8, gravity: 7, size: 0.6, life: 1.2, spin: 6, glow: 1.4 })
        const d = Math.hypot(f.x - player.position.x, f.z - player.position.z)
        audio.play('golden', { vol: Math.max(0.15, 0.8 - d / 110), vary: 0 })
        if (f.kg <= R.power(S.me)) hud.say(`Golden ${FOODS[f.type].name.toLowerCase()}! Worth ${GOLDEN.value}x`, 'gold')
      } else it.announce = true
    },
    gone: ({ id }) => foods.remove(id),
    lift({ id, load, x, z }) {
      const v = views.get(id)
      if (!v) return
      const guessed = S.pending.delete(load.id)
      if (v.colony.hauling(load.id)) v.colony.removeLoad(load.id) // guessed a team, but the player has to carry
      else if (guessed) return // already in the air: the guess was right
      const it = foods.remove(load.id)
      if (v.colony.loads.some((l) => l.id === load.id)) return
      const view = loadView(load)
      v.colony.addLoad(view, { x, y: ground(x, z), z, r: it?.r ?? 0 })
      drawTag(v)
      liftEffects(v, { x, z, size: view.radius, type: load.type, golden: load.golden })
    },
    // A team of ants takes a piece home without its player.
    haul({ id, load, ...way }) {
      const v = views.get(id)
      if (!v) return
      const guessed = S.pending.delete(load.id)
      const known = v.colony.hauling(load.id)
      if (known) {
        Object.assign(known, wayOf(way)) // the server's way and clock count
        return
      }
      const view = loadView(load)
      const from = { x: way.points[0], z: way.points[1], r: foods.remove(load.id)?.r ?? 0 }
      if (guessed) v.colony.removeLoad(load.id)
      v.colony.addHaul(view, wayOf(way), from, serverNow())
      drawTag(v)
      if (!guessed) liftEffects(v, { ...from, size: view.radius, type: load.type, golden: load.golden })
      if (v.local) refresh()
    },
    drop({ id, food }) {
      const v = views.get(id)
      const l = v?.colony.removeLoad(food.id)
      foods.add(food, 9)
      if (!v) return
      drawTag(v)
      fx.burst({ x: food.x, y: ground(food.x, food.z) + 0.2, z: food.z, n: 8, colors: ['#e8d3b0'], shape: 'puff', speed: 4, up: 1.5, size: 1.1, life: 0.55, drag: 3, spread: l?.radius ?? 1 })
      audio.play('drop', { vol: 0.7 * quiet(v), rate: 1.2 - Math.min(0.5, (l?.radius ?? 1) * 0.1) })
      if (v.local) refresh()
    },
    deliver({ id, loads, levels, level, xp, team, zone }) {
      const r = roster.get(id)
      if (r) Object.assign(r, { level, xp })
      const v = views.get(id)
      if (!v) return r && plots.set(r.plot, r)
      if (zone !== here.area.id) {
        // One of the player's teams arrived in a zone they have left.
        S.away = (S.away ?? []).filter((l) => !loads.some((x) => x.id === l.id))
        Object.assign(v.info, { level, xp })
        if (v.pay) hud.landCookies(v.pay)
        v.pay = 0
        if (levels > 0) levelShow(v, level)
        return refresh()
      }
      const flown = team ? null : v.flown
      if (!team) v.flown = null
      const after = () => {
        v.info.level = level
        v.info.xp = xp
        if (levels > 0) levelShow(v, level)
        else plots.set(v.info.plot, v.info)
        if (v.local && v.pay) {
          const p = homeOf(v)
          fly.from(camera, p.mound.x, p.y + 2.5, p.mound.z, v.pay, Math.min(14, 3 + Math.floor(Math.log2(v.pay + 1)))) || hud.landCookies(v.pay)
          fx.burst({ x: p.mound.x, y: p.y + 2.5, z: p.mound.z, n: Math.min(22, 6 + Math.log2(v.pay) * 1.4), colors: ['#ffd84a', '#ffb52e'], shape: 'disc', speed: 6, up: 10, gravity: 20, size: 0.32, life: 0.9 })
          v.pay = 0
        }
      }
      if (flown) {
        // The food was already on its way when the answer came.
        flown.done ? after() : (flown.then = after)
      } else flyHome(v, loads, after, team)
      if (v.local) refresh()
    },
    // Private: what a delivery (or treat, or quest) brought.
    earned(m) {
      const v = mine()
      if (m.cookies > 0) {
        hud.holdCookies(m.cookies)
        if (m.treat) {
          fly.from(camera, treat.x, 4, treat.z, m.cookies, 14) || hud.landCookies(m.cookies)
          hud.big(`+${short(m.cookies)}`, 'Team Lift!')
        } else v.pay = (v.pay ?? 0) + m.cookies
        // Out of sight of the nest the player still hears about it.
        const p = homeOf(v)
        if (m.harvest) hud.say(`Fresh Harvest, double! +${short(m.cookies)} ${icon('cookie')}`, 'gold')
        else if (m.team && Math.hypot(p.mound.x - v.state.x, p.mound.z - v.state.z) > 26) hud.say(`${FOODS[m.type].name} is home! +${short(m.cookies)} ${icon('cookie')}`, 'good')
      }
      if (m.treat && m.levels) levelShow(v, v.info.level + m.levels)
      for (const f of m.found) if (f !== 'feast') setTimeout(() => hud.big(FOODS[f].name, 'New food for the Index!', 'found'), 900)
      questsDone(m.quests)
      if (m.found.includes('feast') || m.type === 'feast') feastShow()
      if (m.double) o.onBigDelivery?.(m.cookies)
    },
    me(p) {
      S.me = p
      const v = mine()
      if (v) {
        v.info.ants = p.ants
        v.info.team = J.teamOf(p).map((a) => [a.u, a.k, a.s])
        v.colony.setCrew(p.ants, v.info.team, 100)
      }
      S.fxAt = performance.now()
      journey.refreshSigns()
      refresh()
    },
    hatch({ id, ants }) {
      const v = views.get(id)
      if (!v) return
      v.info.ants = ants
      v.setCap(o.followers())
      hatchShow(v)
      if (v.local) {
        hud.say(`A new ant hatched! (${ants} ant${ants > 1 ? 's' : ''})`, 'good')
        if (ants >= R.antLimit(100)) hud.big('100 ants!', 'The biggest colony there is')
      }
    },
    ...Object.fromEntries(['found', 'gate', 'foes', 'strike', 'foe', 'hit', 'ko', 'hearts', 'spot', 'hatched', 'eggs', 'drank', 'brewing', 'brewed'].map((k) => [k, journey.on[k]])),
    no({ what, why, need, id, ants, have }) {
      if (what === 'lift') {
        // Take the guess back.
        const g = S.pending.get(id)
        S.pending.delete(id)
        if (g) {
          mine()?.colony.removeLoad(id)
          drawTag(mine())
          if (why !== 'gone') foods.add(g, 9)
        } else if (why === 'gone') foods.remove(id)
        if (why === 'fast') return
      }
      if (what === 'video') o.onVideoRefused?.()
      if (what === 'travel' || what === 'gate') journey.refused()
      if (why === 'far' && what === 'travel') return
      audio.play('no', { vol: 0.6 })
      if (why === 'cookies') hud.say(`${short(need)} more ${icon('cookie')} needed`, 'bad')
      else if (why === 'heavy') hud.say(heavyText(need, ants), 'bad')
      else if (what === 'team' && why === 'ants') hud.say(`Needs ${need} ants, you have ${have}`, 'bad')
      else if (why !== 'stale' && NO_TEXT[why]) hud.say(NO_TEXT[why], 'bad')
      refresh()
    },
    bought(m) {
      audio.play('buy', { vol: 0.8, vary: 0 })
      const name = m.id === 'slot' ? 'One more pot!' : m.id === 'starter' ? 'Starter Chest opened!' : m.slot && COSMETICS[m.slot] ? COSMETICS[m.slot].items[m.id].name : { strength: `Ants lift ${R.strength(S.me) + 1} kg each!`, speed: 'Faster colony!', loads: 'One more team at once!' }[m.id]
      hud.say(name, 'good')
      mine()?.hero.bump(0.6)
    },
    gift,
    secret() {},
    treat(m) {
      S.treatAt = m.at ?? S.treatAt
      if (!yard()) {
        treat.set(m.what === 'done' || m.what === 'gone' ? null : m)
        return
      }
      if (m.what === 'done') {
        const { x, z } = treat
        fx.burst({ x, y: 6, z, n: 60, colors: ['#ffd84a', '#ffb52e', ...CONFETTI], shape: 'disc', speed: 13, up: 14, gravity: 18, size: 0.55, life: 1.5, spread: 4 })
        fx.burst({ x, y: 5, z, n: 14, colors: ['#ffffff'], shape: 'puff', speed: 9, up: 3, size: 3, life: 0.7, drag: 3, spread: 4 })
        audio.play('level', { vol: m.paid[S.id] ? 0.9 : 0.4, vary: 0 })
        audio.duck(1.6)
        if (m.paid[S.id]) addShake(0.5)
        treat.set(null)
      } else if (m.what === 'gone') treat.set(null)
      else {
        treat.set(m)
        if (m.what === 'soon') {
          audio.play('treat', { vol: 0.7, vary: 0 })
          hud.say('A giant treat is falling! Lift it together', 'gold')
        } else if (m.what === 'lift') audio.play('strain', { vol: 0.8 })
      }
      for (const v of views.values()) v.helping = m.what === 'team' || m.what === 'lift' ? m.team.find((x) => x.id === v.id)?.kg ?? 0 : 0
      refresh()
    },
    emote: ({ id, emote }) => o.onEmote?.(views.get(id), emote),
    snap(m) {
      resetPlayer({ x: m.x, y: Math.max(0.05, m.y), z: m.z }, m.yaw ?? player.facing)
      if (m.home) syncYawToPlayer()
      if (m.up) journey.on.awake()
    },
    knobs(k) {
      S.knobs = k
      o.onKnobs(k)
      refresh()
    },
  }

  // Who has nothing to do, as the server counts it.
  function freeCrew() {
    const v = mine()
    if (!v || !S.me || v.helping) return { self: 0, plain: 0, sp: [] }
    const out = [...v.colony.carried(), ...(S.away ?? [])]
    const busy = new Set(out.flatMap((l) => l.sp))
    return { self: v.colony.loads.length ? 0 : 1, plain: Math.max(0, R.plainAnts(S.me) - out.reduce((n, l) => n + l.ants, 0)), sp: J.teamOf(S.me).filter((a) => !busy.has(a.u)).map((a) => ({ u: a.u, lift: R.antLift(a) })) }
  }
  function freeKg() {
    if (!S.me) return 0
    const c = freeCrew()
    return (c.self + c.plain + c.sp.reduce((n, a) => n + a.lift, 0)) * R.antKg(S.me)
  }
  // Who would take this piece now, as the server will decide it too.
  function planFor(it) {
    const v = mine()
    return R.liftPlan(S.me, { kg: it.kg, crew: freeCrew(), carrying: v.colony.loads.length > 0, teams: v.colony.hauls.length + (S.away?.length ?? 0), home: yard() || S.me.burrows.includes(here.area.id), homeOnly: FOODS[it.type].homeOnly })
  }
  const heavyText = (need, ants) => (ants <= 3 ? `Too heavy! ${ants} more ant${ants > 1 ? 's' : ''} needed` : `Too heavy! ${kg(need)} kg more needed`)

  // --- Not enough food: a small card instead of a dead button ---
  let cardAt = -1e9
  let cardWant = null
  function poorCard(price, what = 'ant') {
    const t = performance.now()
    const asked = t - cardAt > 700
    if (!asked) return
    cardAt = t
    cardWant = { price, what }
    audio.play('no', { vol: 0.4 })
    const full = what === 'ant' && S.me.ants >= R.antLimit(S.me.level)
    hud.card(full
      ? { icon: 'nest', title: `Nest level ${S.me.level + 1} needed`, part: S.me.xp / R.xpNeed(S.me.level), text: `${short(S.me.xp)} / ${short(R.xpNeed(S.me.level))} XP`, go: 'Find food' }
      : { icon: what === 'egg' ? 'egg' : 'ant', title: `Need ${short(price - S.me.cookies)} more Cookies`, part: S.me.cookies / price, text: `${short(S.me.cookies)} / ${short(price)}`, go: 'Find food' }, () => {
      S.want = { until: performance.now() + 25000, food: true }
      hud.closeCard()
    })
  }
  function feastShow() {
    hud.big('The Royal Feast!', 'You brought it all the way home')
    audio.play('mythic', { vol: 1, vary: 0 })
    audio.duck(6)
    const p = plots.plots[mine().info.plot]
    for (let i = 0; i < 14; i++) setTimeout(() => {
      const a = i * 1.7
      fx.burst({ x: p.mound.x + Math.cos(a) * 9, y: 8 + (i % 3) * 4, z: p.mound.z + Math.sin(a) * 9, n: 34, colors: [...CONFETTI, '#ffffff'], shape: i % 2 ? 'star' : 'paper', speed: 10, up: 9, gravity: 8, size: 0.65, life: 2.2, spin: 6, glow: i % 2 ? 1.6 : 0 })
      audio.play('pop', { vol: 0.5, rate: 0.7 + Math.random() * 0.6 })
    }, 300 + i * 330)
  }
  function refresh() {
    if (!S.me) return
    S.away = (S.away ?? []).filter((l) => l.end > serverNow() - 3000)
    hud.set(S.me, freeKg(), serverNow())
    // The hatching card goes when it is no longer true.
    if (cardWant && S.me.cookies >= cardWant.price && (cardWant.what !== 'ant' || S.me.ants < R.antLimit(S.me.level))) {
      hud.closeCard()
      cardWant = null
      S.want = null
      audio.play('call', { vol: 0.5, vary: 0 })
      if (yard()) plots.gulp(mine().info.plot, 0.8)
      hud.say('Enough Cookies: come and hatch!', 'gold')
    }
    o.windows().draw()
    const dayReady = S.me.daily.claimed.length < S.me.daily.day
    hud.badge('gift', dayReady || S.me.spin.spins > 0)
    hud.badge('index', Object.values(S.me.index).some((e) => !e.c) || J.pagesOf(S.me).some((x) => x.have >= x.need && !S.me.pages.includes(x.id)))
    touch.setDrop((mine()?.colony.loads.length ?? 0) > 0)
    const ready = S.me.tasks.list.some((q) => !q.got && q.have >= q.n) || (!S.me.tasks.got && S.me.tasks.line.length && S.me.tasks.line.every((q) => q.have >= q.n))
    hud.badge('quests', ready)
  }

  // --- What can be done here -------------------------------------------------------------------------------------
  const prompt = labels.make('prompt', `<div class="key"><svg viewBox="0 0 66 66"><circle cx="33" cy="33" r="29.500" fill="none" stroke="#ffd23f" stroke-width="6" stroke-dasharray="185.400" stroke-dashoffset="185.400"/></svg><i><b>E</b></i></div><div><div class="t"></div><div class="sub"></div></div>`)
  prompt.near = 200
  prompt.far = 220
  const pRing = prompt.el.querySelector('circle')
  const pTitle = prompt.el.querySelector('.t')
  const pSub = prompt.el.querySelector('.sub')
  let hold = 0 // s the action has been held
  let spent = false // must be let go before the next one
  let holdKey = ''
  let strainAt = 0
  let tapped = 0
  let current = null // the action held right now

  let second = null // what else is close: gets the small button
  function findAction() {
    const p = player.position
    const now = serverNow()
    const v = mine()
    if (!v) return null
    const list = []
    // The Team Lift.
    if (treat.isDown(now) && Math.hypot(treat.x - p.x, treat.z - p.z) < TREAT.size + 3.5) {
      const joined = v.helping > 0
      list.push({ d: -9, key: `treat:${joined}`, kind: 'treat', title: 'TEAM LIFT', sub: joined ? 'Let go' : 'Help lift', short: joined ? 'Let go' : 'Help lift', iconHtml: ICON.treat, time: 0.25, x: treat.x + (p.x - treat.x) * 0.55, y: 3.2, z: treat.z + (p.z - treat.z) * 0.55 })
    }
    let best = null
    let bestD = Infinity
    for (const it of foods.items.values()) {
      if (!foods.landed(it)) continue
      const dx = it.x - p.x
      const dz = it.z - p.z
      const edge = Math.hypot(dx, dz) - it.size
      if (edge > REACH.lift - 1 || Math.abs(it.y - p.y) > 4) continue
      // What is in front wins, and what can be lifted wins over what can not.
      const ahead = (dx * Math.sin(player.facing) + dz * Math.cos(player.facing)) / (Math.hypot(dx, dz) || 1)
      const plan = planFor(it)
      const d = edge - ahead * 1.3 + (plan.how ? 0 : 1.2)
      if (d < bestD) {
        bestD = d
        best = { it, plan }
      }
    }
    if (yard()) {
      const nest = plots.plots[v.info.plot].nest
      const dn = Math.hypot(nest.x - p.x, nest.z - p.z)
      if (dn < 5.4) {
        const full = S.me.ants >= R.antLimit(S.me.level)
        const cost = R.antCost(S.me.ants)
        const poor = S.me.cookies < cost
        const max = full && S.me.ants >= 100
        list.push({
          d: dn - 3.8, key: 'nest', kind: 'nest', title: max ? 'Colony is full' : full ? 'Nest is full' : `${short(cost)}${icon('cookie')}`, sub: max ? '100 ants!' : full ? `Reach level ${S.me.level + 1}` : poor ? `${short(cost - S.me.cookies)} more needed` : 'Hatch Ant',
          short: full ? 'Full' : poor ? 'Need more' : 'Hatch', bad: full || poor, max, iconHtml: ICON.egg, time: 0.42, again: true, x: nest.x, y: 1.7, z: nest.z,
        })
      }
    }
    if (best) {
      const { it, plan } = best
      const heavy = plan.why === 'heavy'
      const wait = !plan.how && !heavy ? plan.why : null // 'hands' or 'busy'
      const f = FOODS[it.type]
      const more = heavy ? (plan.ants <= 3 ? `${plan.ants} more ant${plan.ants > 1 ? 's' : ''}` : `${kg(plan.need)} kg more`) : ''
      list.push({
        d: bestD, key: `food:${it.id}`, kind: 'food', it, plan, need: plan.need, more: plan.ants, how: plan.how, heavy, wait,
        title: `${it.golden ? 'Golden ' : ''}${f.name}`.toUpperCase(), sub: wait === 'hands' ? 'Deliver first' : wait ? 'Ants are busy' : heavy ? more : plan.how === 'team' ? 'Send home' : 'Carry', short: wait === 'hands' ? 'Full' : wait ? 'Busy' : heavy ? 'Too heavy' : plan.how === 'team' ? 'Send' : 'Carry',
        bad: !plan.how, iconHtml: `<img src="${foodPicture(it.type)}" alt="">`, time: LIFT_HOLD + Math.min(0.7, it.kg / 3000), x: it.x, y: it.y + it.size * 0.8, z: it.z,
      })
    }
    for (const s of here.area.secrets) {
      const d = Math.hypot(s.x - p.x, s.z - p.z)
      if (S.me.secrets.includes(`${here.area.id}:${s.id}`) || d > REACH.secret) continue
      list.push({ d: d - 2, key: `secret:${s.id}`, kind: 'secret', id: s.id, title: '???', sub: 'Look inside', short: 'Look', iconHtml: ICON.secret, time: 0.7, x: s.x, y: ground(s.x, s.z) + 1.6, z: s.z })
    }
    journey.actions(list)
    if (!list.length) {
      second = null
      return null
    }
    // The nearest wins; what is held stays until something is clearly nearer.
    list.sort((a, b) => a.d - (a.key === holdKey ? 0.8 : 0) - (b.d - (b.key === holdKey ? 0.8 : 0)))
    second = list.find((x, i) => i > 0 && !x.bad && x.kind !== list[0].kind && x.kind !== 'food') ?? null
    return list[0]
  }

  function perform(a) {
    const v = mine()
    sendPose(true)
    if (a.kind === 'food') {
      if (a.wait) return hud.say(NO_TEXT[a.wait], 'bad')
      if (a.heavy) return
      // Guess that it works: up it goes, the server confirms or takes it back.
      const it = foods.remove(a.it.id)
      if (!it) return
      const load = { id: it.id, type: it.type, kg: it.kg, golden: it.golden, value: R.foodValue(it.type, it.kg, it.golden), how: a.how, ants: a.plan.crew.plain, sp: a.plan.crew.sp, zone: here.area.id, radius: it.size }
      S.pending.set(it.id, { id: it.id, type: it.type, kg: it.kg, x: it.x, z: it.z, r: it.r, g: it.golden })
      if (a.how === 'team') {
        const way = yard() ? routeHome(AREA, v.info.plot, it.x, it.z, R.moundRadius(S.me.level)) : routeHome(here.area, BURROW, it.x, it.z, 2)
        v.colony.addHaul(load, { ...way, at: serverNow(), speed: R.haulSpeed(S.me, S.knobs) }, it, serverNow())
        if (S.me.stats.delivered < 4) hud.say('Your ants take it home. Find more food!', 'good')
      } else v.colony.addLoad(load, { x: it.x, y: it.y, z: it.z, r: it.r })
      drawTag(v)
      liftEffects(v, it)
      send('lift', { id: it.id })
      refresh()
    } else if (a.kind === 'nest') {
      if (a.bad) {
        if (a.max) return hud.say('100 ants: the biggest colony there is!', 'gold')
        return poorCard(R.antCost(S.me.ants), 'ant')
      }
      plots.shakeEgg(v.info.plot, 0.3)
      send('hatch')
    } else if (a.kind === 'treat') {
      send('treat', { on: !(v.helping > 0) })
      v.hero.bump(-0.5)
      audio.play('pop', { vol: 0.6 })
    } else if (a.kind === 'secret') send('secret', { id: a.id })
    else journey.perform(a)
  }

  function updateAction(dt, t) {
    const a = inputState.frozen ? null : findAction()
    const v = mine()
    foods.target = a?.it ?? null
    prompt.on = !!a && (!a.wait || inputState.action) // when nobody is free only if asked
    v.hero.lookAt = a ? { x: a.x, y: a.y, z: a.z } : lookAround()
    if (a) {
      prompt.x = a.x
      prompt.y = a.y + (a.kind === 'food' ? 0.2 : 0)
      prompt.z = a.z
      if (pTitle.last !== a.title) pTitle.innerHTML = pTitle.last = a.title
      if (pSub.last !== a.sub) pSub.innerHTML = pSub.last = a.sub
      prompt.el.classList.toggle('bad', !!a.bad)
    }
    touch.setAction(a ? { label: a.short, icon: a.iconHtml, tone: a.bad ? 'bad' : '' } : null)
    touch.setSecond(a && second ? { label: second.short, icon: second.iconHtml } : null)
    hud.second(a && second ? second.sub : '')
    current = null

    if (!inputState.action || !a) spent = spent && inputState.action
    if (!a || a.key !== holdKey) {
      hold = 0
      holdKey = a?.key ?? ''
    }
    const holding = !!a && inputState.action && !spent
    // A short tap at an egg shows its odds; holding hatches.
    if (!inputState.action && tapped > 0 && tapped < 0.32 && a?.kind === 'egg') o.windows().show('egg')
    tapped = holding ? tapped + dt : 0
    v.colony.rush = null
    v.hero.strain += ((holding && a.kind === 'food' ? 1 : v.helping ? 0.6 : 0) - v.hero.strain) * Math.min(1, dt * 12)
    let k = 0
    if (holding) {
      current = a
      hold += dt
      k = Math.min(1, hold / a.time)
      if (a.kind === 'food' && !a.wait) {
        // One place in the ring is the player's, unless a team does it alone.
        const need = a.plan.crew ? a.plan.crew.plain + a.plan.crew.sp.length : 100
        v.colony.rush = { x: a.it.x, z: a.it.z, radius: a.it.size, ants: need }
        a.it.shake = a.heavy ? 0.45 + 0.3 * Math.sin(t * 13) : 0.2 + k
        if (t - strainAt > 0.24) {
          strainAt = t
          audio.play('strain', { vol: 0.28 + k * 0.3, rate: 0.9 + k * 0.5 })
          fx.burst({ x: a.it.x, y: a.it.y + 0.15, z: a.it.z, n: 3, colors: ['#d9c19a'], shape: 'puff', speed: 2.5, up: 1, size: 0.7, life: 0.4, drag: 3, spread: a.it.size })
        }
        if (a.heavy) {
          // They try, and they show how many are missing.
          k = Math.min(0.62, k * 0.75) + Math.sin(t * 40) * 0.02
          if (hold > 0.85) {
            spent = true
            hold = 0
            audio.play('no', { vol: 0.6 })
            hud.say(heavyText(a.need, a.more), 'bad')
            const l = foodLabels.get(a.it.id)
            if (l) l.shake = 1
            v.hero.bump(0.5)
          }
        }
      } else if (a.kind === 'nest' && !a.bad) plots.shakeEgg(v.info.plot, 0.12)
      if (hold >= a.time && !(a.kind === 'food' && a.heavy)) {
        perform(a)
        hold = 0
        k = 0
        spent = !a.again || a.bad
      }
    } else hold = 0
    pRing.style.strokeDashoffset = `${185.4 * (1 - k)}`
    touch.setProgress(k)
    if (v.helping && (treat.isDown(serverNow()) || treat.info?.liftAt)) v.colony.rush = { x: treat.x, z: treat.z, radius: TREAT.size * 0.8, ants: 100 }
  }
  // With nothing in reach the head turns to the nearest food.
  function lookAround() {
    let best = null
    let bd = 11
    for (const it of foods.items.values()) {
      const d = Math.hypot(it.x - player.position.x, it.z - player.position.z)
      if (d < bd) {
        bd = d
        best = it
      }
    }
    return best ? { x: best.x, y: best.y + 0.6, z: best.z } : null
  }

  // --- Food labels: the nearest six ------------------------------------------------------------------------------------
  const pool = Array.from({ length: COARSE_POINTER ? 5 : 6 }, () => Object.assign(labels.make('food', `<div class="name"></div><div class="kg">${icon('weight')}<span></span></div>`), { near: 13, far: 34, id: 0, rank: 0 }))
  const foodLabels = new Map()
  let labelAt = 0
  function updateFoodLabels(t, dt) {
    for (const l of pool) if (l.shake > 0) l.shake = Math.max(0, l.shake - dt * 2.2)
    if (t < labelAt) return
    labelAt = t + 0.14
    const p = player.position
    const near = []
    for (const it of foods.items.values()) {
      const d = Math.hypot(it.x - p.x, it.z - p.z) - it.size
      if (d < 17 && foods.landed(it)) near.push([d, it])
    }
    near.sort((a, b) => a[0] - b[0])
    near.length = Math.min(near.length, pool.length)
    const keep = new Set(near.map(([, it]) => it.id))
    for (const l of pool) if (!keep.has(l.id)) {
      foodLabels.delete(l.id)
      l.id = 0
      l.on = false
    }
    const can = freeKg()
    for (const [, it] of near) {
      let l = foodLabels.get(it.id)
      if (!l) {
        l = pool.find((x) => !x.id)
        l.id = it.id
        foodLabels.set(it.id, l)
        const f = FOODS[it.type]
        l.el.querySelector('.name').textContent = `${it.golden ? 'Golden ' : ''}${f.name}`
        l.el.querySelector('.name').style.color = it.golden ? '' : RARITY[f.rarity].color
        l.el.querySelector('.kg span').textContent = `${kg(it.kg)} kg`
        l.el.classList.toggle('gold', it.golden)
      }
      l.el.classList.toggle('heavy', it.kg > can + 1e-6)
      l.x = it.x
      l.y = it.y + it.size * 1.75 + 0.75
      l.z = it.z
      l.on = true
    }
  }

  // --- The treat's label --------------------------------------------------------------------------------------------------
  const tLabel = Object.assign(labels.make('treat', '<div class="n"></div><div class="bar"><b></b></div>'), { near: 30, far: 130, min: 0.7 })
  const tText = tLabel.el.querySelector('.n')
  const tBar = tLabel.el.querySelector('.bar b')
  function updateTreat(t) {
    const now = serverNow()
    treat.update(t, now, () => {
      const d = Math.hypot(treat.x - player.position.x, treat.z - player.position.z)
      audio.play('land2', { vol: Math.max(0.25, 1 - d / 120) })
      addShake(Math.max(0.1, 0.8 - d / 80))
      fx.burst({ x: treat.x, y: 0.4, z: treat.z, n: 34, colors: ['#e8c9a0', '#cba57a'], shape: 'puff', speed: 16, up: 3, size: 2.6, life: 0.9, drag: 2.6, spread: 5 })
      fx.burst({ x: treat.x, y: 0.4, z: treat.z, n: 24, colors: DIRT, shape: 'disc', speed: 11, up: 11, gravity: 24, size: 0.45, life: 1, spread: 5 })
    })
    const i = treat.info
    tLabel.on = !!i && now >= i.landAt
    if (!yard()) tLabel.on = false
    if (!tLabel.on) return
    let force = 0
    for (const m of i.team) force += m.kg
    const need = treat.weight(now)
    const html = i.liftAt ? 'Heave!' : `Team Lift ${kg(Math.min(force, need))} / ${kg(need)} kg`
    if (tText.last !== html) tText.textContent = tText.last = html
    tBar.style.width = `${Math.min(100, (force / need) * 100)}%`
    // Above it from afar, on its near side when standing there.
    const dx = player.position.x - treat.x
    const dz = player.position.z - treat.z
    const d = Math.hypot(dx, dz) || 1
    const close = d < 24
    tLabel.x = treat.x + (close ? (dx / d) * 6 : 0)
    tLabel.y = close ? 6.8 : 16.5
    tLabel.z = treat.z + (close ? (dz / d) * 6 : 0)
  }

  // --- Where the arrow points ------------------------------------------------------------------------------------------------
  let hint = ''
  let glow = null
  function guideTarget() {
    const v = mine()
    const me = S.me
    hint = ''
    glow = null
    const first = me.stats.delivered === 0
    const l = v.colony.loads[0]
    if (l) {
      if (first) hint = 'Carry it home'
      if (FOODS[l.type].homeOnly) {
        hint = 'Carry the feast home, through the house and the garden'
        return yard() ? plots.plots[v.info.plot].mound : journey.lead({ zone: 'garden', x: 0, z: 0 })
      }
      return homeOf(v).mound
    }
    // Asked for: 'Find food' on a card, or 'Show me' on a quest.
    if (S.want && performance.now() < S.want.until) {
      const to = S.want.food ? journey.findFood() : journey.lead(S.want.spot)
      if (to?.id) glow = to
      if (to && Math.hypot(to.x - v.state.x, to.z - v.state.z) < 3 && !S.want.food) S.want = null
      return to
    }
    const cost = R.antCost(me.ants)
    if (yard() && me.ants < 3 && me.cookies >= cost && me.ants < R.antLimit(me.level)) {
      hint = me.ants === 0 ? 'Hatch your first ant' : ''
      return plots.plots[v.info.plot].nest
    }
    if (me.ants < 2) {
      let best = null
      let bd = Infinity
      for (const it of foods.items.values()) {
        if (!foods.landed(it) || it.kg > R.power(me)) continue
        const d = Math.hypot(it.x - player.position.x, it.z - player.position.z) + (it.type === 'crumb' ? 0 : 6)
        if (d < bd) {
          bd = d
          best = it
        }
      }
      if (first) hint = 'Pick up the crumb'
      return best
    }
    // The first gate, egg, drink and guard are always pointed at; so is the way there later on.
    const q = R.currentQuest(me)
    if (['gate', 'egg', 'foe'].includes(q.type) && (q.type !== 'gate' || !J.gateNeed(me, LINK[q.link], LINK[q.link].from ?? 'a')) && !(q.type === 'egg' && me.cookies < 100)) {
      if (q.type === 'foe' && R.power(me) * R.attackBonus(me) < here.area.guard?.power * 0.6) return null
      const to = journey.lead(journey.questSpot(q))
      return to && Math.hypot(to.x - v.state.x, to.z - v.state.z) > 7 ? to : null
    }
    return null
  }
  function showWay(q) {
    S.want = { until: performance.now() + 60000, spot: journey.questSpot(q) }
    const to = journey.lead(S.want.spot)
    if (!to) hud.say('Look around in this zone', 'good')
    else if (S.want.spot.zone !== here.area.id) hud.say('Follow the arrow to the next zone', 'good')
  }
  const hintEl = document.createElement('div')
  hintEl.className = 'hint out'
  hud.root.append(hintEl)

  // --- Every frame -----------------------------------------------------------------------------------------------------------------
  let poseT = 0
  let lastPose = ''
  function sendPose(force = false) {
    const p = player.position
    const speed = Math.hypot(player.velocity.x, player.velocity.z)
    const m = { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, z: Math.round(p.z * 100) / 100, r: Math.round(player.facing * 100) / 100, s: Math.round(speed * 10) / 10, f: (player.grounded ? 0 : DOING.air) | (current && !current.wait ? DOING[current.kind] ?? 0 : 0) }
    const key = `${m.x},${m.y},${m.z},${m.r},${m.s},${m.f}`
    if (!force && key === lastPose && poseT < 1) return
    lastPose = key
    poseT = 0
    m.t = Math.round(performance.now())
    send('pose', m)
  }

  let mood = 0
  let trailAt = 0
  function trail(v) {
    const id = v.info.wear.trail
    if (id === 'none' || v.state.speed < 2) return
    const c = COSMETICS.trail.items[id]
    if (!c) return
    const back = Math.min(v.colony.length, 5 + Math.random() * 8) * Math.random()
    const x = v.state.x - Math.sin(v.state.yaw) * back + (Math.random() - 0.5) * 1.4
    const z = v.state.z - Math.cos(v.state.yaw) * back + (Math.random() - 0.5) * 1.4
    const look = {
      petals: { shape: 'petal', gravity: 2.4, vy: 2.4, size: 0.42, life: 1.4, spin: 4, wave: 1 }, pollen: { shape: 'dot', vy: 0.8, size: 0.34, life: 1.3, glow: 1.2 },
      bubbles: { shape: 'ring', vy: 1.7, size: 0.5, life: 1.5, wave: 0.8 }, stars: { shape: 'star', vy: 1.4, size: 0.55, life: 1, spin: 4, glow: 1.5 },
      leaves: { shape: 'leaf', gravity: 2.4, vy: 2.6, size: 0.5, life: 1.4, spin: 5, wave: 1 }, sprinkles: { shape: 'paper', gravity: 9, vy: 5, size: 0.24, life: 1, spin: 9 },
      firefly: { shape: 'dot', vy: 0.6, size: 0.42, life: 2.2, wave: 2.4, glow: 2.2 },
    }[id]
    fx.one({ x, y: v.state.y + 0.4 + Math.random() * 1.2, z, drag: 0.8, ...look, color: id === 'sprinkles' ? CONFETTI[(Math.random() * 6) | 0] : c.color })
  }

  function update(dt, t) {
    const v = mine()
    if (!v || !S.me) return
    const now = performance.now() / 1000
    // The local ant follows the physics body.
    const p = player.renderPosition
    const used = v.colony.loads.reduce((n, l) => n + l.kg, 0)
    player.speedScale = R.speedBonus(S.me) * R.loadSpeed(used, R.power(S.me)) * (S.knobs.moveSpeed ?? 1)
    player.gravityScale = S.knobs.gravity ?? 1
    Object.assign(v.state, { x: p.x, y: p.y, z: p.z, yaw: player.facing, speed: Math.hypot(player.velocity.x, player.velocity.z), vy: player.velocity.y, grounded: player.grounded })
    if (player.landed > 5) {
      const k = Math.min(1, player.landed / 16)
      v.hero.bump(k)
      fx.burst({ x: p.x, y: p.y + 0.1, z: p.z, n: 7, colors: ['#e8dcc0'], shape: 'puff', speed: 4, up: 1, size: 0.8, life: 0.45, drag: 3 })
      audio.play('land', { vol: 0.35 + k * 0.4 })
    }
    if (player.landed) player.landed = 0
    if (player.jumped) {
      player.jumped = false
      v.hero.bump(-0.6)
      audio.play('jump', { vol: 0.45 })
    }
    poseT += dt
    if (poseT >= NET.poseEvery) sendPose()

    // Home with something: it is delivered at once.
    if (v.colony.loads.length && !v.flown && !S.pending.size && atHome(p, v)) {
      const loads = v.colony.loads.map((l) => ({ ...l }))
      const flight = { done: false, then: null, at: t }
      v.flown = flight
      sendPose(true)
      send('deliver')
      if (v.flown === flight) {
        flyHome(v, loads, () => {
          flight.done = true
          flight.then?.()
        })
      }
    } else if (v.flown && t - v.flown.at > 4) {
      v.flown = null // no answer: ask for the truth
      send('sync')
    }

    setColony(S.me.ants, v.colony.biggest)
    updateAction(dt, t)
    journey.update(dt, t, current)
    let steps = 0
    swarm.look(camera)
    for (const w of views.values()) {
      if (!w.local) {
        const rush = (w.colony.rush = busyWith(w))
        w.hero.lookAt = rush && { x: rush.x, y: w.state.y + 1, z: rush.z }
        w.hero.strain += ((rush ? (w.helping ? 0.6 : 1) : 0) - w.hero.strain) * Math.min(1, dt * 12)
      }
      w.update(dt, t, now, serverNow())
      const s = w.state
      const loud = quiet(w)
      if (w.hero.stepped && loud > 0.3) {
        const heavy = w.colony.biggest
        fx.one({ x: s.x - Math.sin(s.yaw) * 0.8 + (Math.random() - 0.5) * 1.6, y: s.y + 0.12, z: s.z - Math.cos(s.yaw) * 0.8, vy: 0.7, size: 0.45 + heavy * 0.1, life: 0.42, color: '#e6d6b4', shape: 'puff', drag: 2 })
        audio.play(heavy > 1.4 ? 'thud' : 'step', { vol: (w.local ? 0.24 : 0.12) * loud * (1 + heavy * 0.2), rate: heavy > 1.4 ? 1.5 - Math.min(0.7, heavy * 0.12) : 1, vary: 0.12 })
        if (w.colony.count > 4 && Math.random() < 0.6) {
          const i = (Math.random() * w.colony.count) | 0
          fx.one({ x: w.colony.x[i], y: w.colony.y[i] + 0.1, z: w.colony.z[i], vy: 0.5, size: 0.5, life: 0.4, color: '#e6d6b4', shape: 'puff', drag: 2 })
        }
      }
      if (s.speed > 1) steps += Math.min(1, w.colony.count / 40) ** 0.5 * loud
      if (t > trailAt) trail(w)
      w.tag.x = s.x
      w.tag.y = s.y + 3.05 + (w.colony.loads[0]?.radius <= 1.35 ? w.colony.loads[0].radius * 1.7 : 0)
      w.tag.z = s.z
      w.tag.on = !w.local || w.colony.loads.length > 0 || !!w.talk
      if (w.talkFor > 0 && (w.talkFor -= dt) <= 0) {
        w.talk = ''
        drawTag(w)
      }
    }
    if (t > trailAt) trailAt = t + 0.09 / fx.scale
    audio.march(Math.min(1, steps), Math.min(1, v.state.speed / 14))
    // Music: lively while things happen, calm when the player rests.
    const busy = v.state.speed > 3 || v.colony.loads.length || inputState.action
    mood += ((busy ? 1 : 0) - mood) * Math.min(1, dt * (busy ? 0.35 : 0.12))
    audio.setMood(mood > 0.55 ? 1 : mood < 0.25 ? 0 : Math.round(mood * 4) / 4)

    updateFoodLabels(t, dt)
    updateTreat(t)
    const to = guideTarget()
    foods.glow = glow?.id ? glow : null
    arrow.update(dt, t, v.state, scenesOn() ? null : to)
    if (scenesOn()) hint = ''
    if (hintEl.textContent !== hint) hintEl.textContent = hint
    foods.update(dt, t, allColonies(), camera, blob)
    swarm.update(camera)
    life.update(dt, t, v.state, goldenItems())
    hud.update(dt, serverNow())
  }
  function atHome(p, v) {
    if (yard()) return R.onPlot(AREA, S.plot, p.x, p.z, REACH.plotPad)
    if (!S.me.burrows.includes(here.area.id) || FOODS[v.colony.loads[0].type].homeOnly) return false
    const m = burrowMouth(here.area)
    return Math.hypot(p.x - m.x, p.z - m.z) < REACH.burrow - 1.5
  }
  // What another player's ants are busy with. Only the kind comes over the net; the thing itself is the nearest one.
  function busyWith(v) {
    const s = v.state
    if (v.helping && treat.info && yard()) return { x: treat.x, z: treat.z, radius: TREAT.size * 0.8, ants: 100 }
    if (!v.doing || s.speed > 9) return null
    const nearest = (list, reach, size) => {
      let best = null
      let bd = reach
      for (const it of list) {
        const d = Math.hypot(it.x - s.x, it.z - s.z) - size(it)
        if (d < bd && !it.down) {
          bd = d
          best = it
        }
      }
      return best
    }
    if (v.doing & DOING.food) {
      const it = nearest(foods.items.values(), REACH.lift, (f) => f.size)
      if (!it) return null
      it.shake = Math.max(it.shake ?? 0, 0.45)
      return { x: it.x, z: it.z, radius: it.size, ants: Math.max(1, Math.ceil(it.kg / (v.info.str || 1))) }
    }
    if (v.doing & DOING.foe) {
      const f = nearest(o.foes.list.values(), FIGHT.reach + 2, (f) => f.k.size)
      return f && { x: f.x, z: f.z, radius: f.k.size * 0.55, ants: 100, climb: f.size * 0.9 }
    }
    const g = nearest(o.world.gates, REACH.gate + 1, () => 0)
    return g && { x: g.x + Math.sin(g.yaw) * 1.6, z: g.z + Math.cos(g.yaw) * 1.6, radius: 3.2, ants: 100, climb: g.link.kind === 'climb' ? 6 : 0.8 }
  }
  const blob = (x, z, size, y) => swarm.blob(x, z, size, y)
  function* allColonies() {
    for (const v of views.values()) yield v.colony
  }
  const scenesOn = () => o.scenes.on
  const goldList = []
  function goldenItems() {
    goldList.length = 0
    for (const it of foods.items.values()) if (it.golden || it === foods.glow) goldList.push(it)
    return goldList
  }

  return {
    state: S,
    mine,
    send,
    serverNow,
    talk,
    refresh,
    update,
    drawTag,
    journey,
    showWay,
    freeKg,
    // Slow motion and the short stops of big hits: how fast time runs now.
    pace(dt) {
      if (stop > 0) {
        stop -= dt
        return 0.05
      }
      if (slowFor > 0) {
        slowFor -= dt
        time = 0.3
      } else time += (1 - time) * Math.min(1, dt * 8)
      return time
    },
    second() {
      if (second) perform(second)
    },
    // The odds of the egg close by.
    oddsHere() {
      if (here.area.egg && Math.hypot(here.area.egg.x - player.position.x, here.area.egg.z - player.position.z) < REACH.egg) o.windows().show('egg')
    },
    // The player with this Bloxity account, if they are here.
    byAccount: (id) => [...views.values()].find((v) => v.info.account && v.info.account === id),
    // A new connection: its messages come in through receive().
    attach(link) {
      S.link = link
    },
    receive(type, msg) {
      if (type !== 'welcome' && !S.me) return
      on[type]?.(msg)
    },
    drop() {
      const v = mine()
      if (!v?.colony.loads.length || v.flown) return
      v.hero.bump(0.4)
      sendPose(true)
      send('drop')
    },
    home: () => send('home'),
    setCaps() {
      for (const v of views.values()) v.setCap(o.followers())
    },
  }
}
