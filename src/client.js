// The game as the player sees it: turns the server's messages into views, finds what the player can do right
// now (carry, hatch, help lift, look inside), and gives every action its reaction at once, before the server
// has answered. No rules are decided here: game/sim.js (offline) or the server does that.
import { AREA, COARSE_POINTER, NET } from './config.js'
import { FOODS, GOLDEN, RARITY, REACH, TREAT } from './game/data.js'
import * as R from './game/rules.js'
import { routeHome } from './game/route.js'
import { inputState } from './input.js'
import { player, resetPlayer, setSpawn } from './player.js'
import { addShake, pullBack, pushIn, setColony, syncYawToPlayer } from './camera.js'
import { PlayerView } from './players.js'
import { ICON, icon, kg, short } from './ui/icons.js'
import { esc } from './ui/labels.js'
import { foodPicture } from './ui/thumb.js'
import { COSMETICS } from './game/data.js'

const NO_TEXT = {
  gone: 'Somebody was faster!', far: 'Too far away', hands: 'Your hands are full. Deliver first!', limit: 'The nest is full. Level it up!',
  max: 'That is the maximum!', video: 'That video did not count. Try again later', none: 'No spins left', busy: 'Your ants are busy. They will be back soon!', claimed: 'Already claimed', locked: 'Not yet!',
}
const CONFETTI = ['#ff4b5c', '#ffd23f', '#3d9bff', '#7be04a', '#ff7ac6', '#b06bff']
const DIRT = ['#8d5a35', '#6b3d20', '#a5683a']
const GRASS = ['#6fdc4a', '#9be84f', '#3faa2a']
const LIFT_HOLD = 0.4

export function createClient(o) {
  const { scene, camera, plots, foods, swarm, hud, fx, fly, audio, labels, arrow, life, treat, touch } = o
  const views = new Map()
  const S = {
    id: null, plot: null, me: null, views, offset: 0, treatAt: 0, knobs: {}, link: null,
    pending: new Map(), // food id -> what was guessed (a lift the server has not confirmed)
    sentAt: 0, arrived: 0,
  }
  const serverNow = () => Date.now() + S.offset
  const mine = () => views.get(S.id)
  const send = (type, msg) => S.link?.send(type, msg)
  const quiet = (v) => (v ? Math.max(0, 1 - Math.hypot(v.state.x - player.position.x, v.state.z - player.position.z) / 55) : 1)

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
    for (const l of info.loads) v.colony.addLoad(loadView(l), { x: v.state.x, z: v.state.z })
    for (const h of info.hauls) v.colony.addHaul(loadView(h.load), wayOf(h), { x: h.points[0], z: h.points[1] }, serverNow())
    plots.set(info.plot, info)
    drawTag(v)
  }
  function removePlayer(id) {
    const v = views.get(id)
    if (!v) return
    views.delete(id)
    labels.drop(v.tag)
    plots.set(v.info.plot, null)
    v.dispose()
  }
  const loadView = (l) => ({ id: l.id, type: l.type, kg: l.kg, golden: l.golden, value: l.value, ants: l.ants, radius: R.foodSize(l.type, l.kg) })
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
    fx.burst({ x: item.x, y: 0.3, z: item.z, n: 9 + item.size * 5, colors: [...DIRT, ...GRASS], shape: 'leaf', speed: 3 + item.size * 1.6, up: 5 + item.size, gravity: 16, size: 0.3 + item.size * 0.09, life: 0.8, spin: 7, spread: item.size * 0.7 })
    fx.burst({ x: item.x, y: 0.2, z: item.z, n: 7, colors: ['#e8d3b0'], shape: 'puff', speed: 3 + item.size, up: 1.2, size: 0.8 + item.size * 0.35, life: 0.6, drag: 3, spread: item.size * 0.6 })
    audio.play('pop', { vol: 0.9 * loud, rate: 1.25 - Math.min(0.55, item.size * 0.11) })
    if (v.local) {
      pushIn(1)
      if (item.golden) audio.play('golden', { vol: 0.8, vary: 0 })
      else if (FOODS[item.type].rarity !== 'common') audio.play('rare', { vol: 0.5, vary: 0 })
    }
  }
  // Loads leave the ants, arc into the mound, and the mound gulps.
  function flyHome(v, loads, onAll, team = false) {
    const p = plots.plots[v.info.plot]
    let left = loads.length
    loads.forEach((l, i) => {
      const seen = v.colony.removeLoad(l.id)
      if (!seen) {
        if (--left === 0) onAll?.()
        return
      }
      foods.fly(seen, { x: p.mound.x, y: 1.2 + p.level * 0.12, z: p.mound.z }, () => {
        const loud = quiet(v)
        plots.gulp(p.i, 0.3 + seen.radius * 0.18)
        fx.burst({ x: p.mound.x, y: 1.6 + p.level * 0.1, z: p.mound.z, n: 12, colors: DIRT, shape: 'disc', speed: 5, up: 7, gravity: 20, size: 0.28, life: 0.8, spread: 1 })
        fx.burst({ x: p.mound.x, y: 1.2, z: p.mound.z, n: 6, colors: ['#e8c9a0'], shape: 'puff', speed: 5, up: 2, size: 1.5, life: 0.6, drag: 3, spread: 1.6 })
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
    const p = plots.plots[v.info.plot]
    plots.levelUp(p.i, level)
    const loud = quiet(v)
    audio.play('level', { vol: 0.9 * loud, vary: 0 })
    for (let i = 0; i < 3; i++) {
      setTimeout(() => fx.burst({ x: p.mound.x + (i - 1) * 3, y: 3, z: p.mound.z + 1, n: 26, colors: CONFETTI, shape: 'paper', speed: 6, up: 13, gravity: 13, size: 0.42, life: 2, drag: 1.1, spin: 9 }), i * 170)
    }
    if (v.local) {
      pullBack(2.4, 9)
      audio.duck(2)
      hud.big(`Nest level ${level}!`, `Room for ${R.antLimit(level)} ants`)
    }
  }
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
        hud.say(`Quest done! +${short(q.cookies)} ${icon('cookie')}`, 'good')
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
      S.pending.clear()
      S.plot = AREA.plots[m.plot]
      for (const id of [...views.keys()]) removePlayer(id)
      foods.clear()
      for (const f of m.foods) foods.add(f, 9)
      for (const p of m.players) addPlayer(p)
      if (!m.again) for (const p of m.players) if (p.id !== m.id) o.onHere?.(p)
      treat.set(m.treat)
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
      S.arrived++
    },
    join(p) {
      if (p.id === S.id || views.has(p.id)) return
      addPlayer(p)
      hud.say(`${esc(p.name || 'An ant')} moved in`, '')
      o.onJoin?.(p)
    },
    leave: ({ id }) => removePlayer(id),
    info(p) {
      const v = views.get(p.id)
      if (!v) return
      v.sync({ ...p, loads: v.info.loads, hauls: v.info.hauls })
      plots.set(p.plot, p)
      drawTag(v)
    },
    pos({ p }) {
      const now = performance.now() / 1000
      for (const [id, x, y, z, yaw, s, f, sent] of p) if (id !== S.id) views.get(id)?.push(now, x, y, z, yaw, s, f, sent)
    },
    food(f) {
      const it = foods.add(f, f.turned ? 9 : (serverNow() - f.at) / 1000)
      if (f.turned) {
        fx.burst({ x: f.x, y: 1.5, z: f.z, n: 20, colors: ['#ffe27a', '#ffc21a'], shape: 'star', speed: 5, up: 8, gravity: 7, size: 0.6, life: 1.2, spin: 6, glow: 1.4 })
        const d = Math.hypot(f.x - player.position.x, f.z - player.position.z)
        audio.play('golden', { vol: Math.max(0.15, 0.8 - d / 110), vary: 0 })
        if (R.antsFor(f.kg, R.strength(S.me)) <= 1 + S.me.ants) hud.say(`Golden ${FOODS[f.type].name.toLowerCase()}! Worth ${GOLDEN.value}x`, 'gold')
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
      v.colony.addLoad(view, { x, z, r: it?.r ?? 0 })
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
      fx.burst({ x: food.x, y: 0.2, z: food.z, n: 8, colors: ['#e8d3b0'], shape: 'puff', speed: 4, up: 1.5, size: 1.1, life: 0.55, drag: 3, spread: l?.radius ?? 1 })
      audio.play('drop', { vol: 0.7 * quiet(v), rate: 1.2 - Math.min(0.5, (l?.radius ?? 1) * 0.1) })
      if (v.local) refresh()
    },
    deliver({ id, loads, levels, level, xp, team }) {
      const v = views.get(id)
      if (!v) return
      const flown = team ? null : v.flown
      if (!team) v.flown = null
      const after = () => {
        v.info.level = level
        v.info.xp = xp
        if (levels > 0) levelShow(v, level)
        else plots.set(v.info.plot, v.info)
        if (v.local && v.pay) {
          const p = plots.plots[v.info.plot]
          fly.from(camera, p.mound.x, 2.5, p.mound.z, v.pay, Math.min(14, 3 + Math.floor(Math.log2(v.pay + 1)))) || hud.landCookies(v.pay)
          fx.burst({ x: p.mound.x, y: 2.5, z: p.mound.z, n: Math.min(22, 6 + Math.log2(v.pay) * 1.4), colors: ['#ffd84a', '#ffb52e'], shape: 'disc', speed: 6, up: 10, gravity: 20, size: 0.32, life: 0.9 })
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
        const p = plots.plots[v.info.plot]
        if (m.team && Math.hypot(p.mound.x - v.state.x, p.mound.z - v.state.z) > 26) hud.say(`${FOODS[m.type].name} is home! +${short(m.cookies)} ${icon('cookie')}`, 'good')
      }
      if (m.treat && m.levels) levelShow(v, v.info.level + m.levels)
      for (const f of m.found) setTimeout(() => hud.big(FOODS[f].name, 'New food for the Index!', 'found'), 900)
      questsDone(m.quests)
      if (m.double) o.onBigDelivery?.(m.cookies)
    },
    me(p) {
      S.me = p
      const v = mine()
      if (v) {
        v.info.ants = p.ants
        v.colony.setCount(p.ants, 100)
      }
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
    no({ what, why, need, id }) {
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
      audio.play('no', { vol: 0.6 })
      if (why === 'cookies') hud.say(`${short(need)} more ${icon('cookie')} needed`, 'bad')
      else if (why === 'heavy') hud.say(`Too heavy! ${need} more ant${need > 1 ? 's' : ''} needed`, 'bad')
      else if (why !== 'stale' && NO_TEXT[why]) hud.say(NO_TEXT[why], 'bad')
      refresh()
    },
    bought(m) {
      audio.play('buy', { vol: 0.8, vary: 0 })
      const name = m.slot ? COSMETICS[m.slot].items[m.id].name : { strength: `Ants lift ${R.strength(S.me) + 1} kg each!`, speed: 'Faster colony!', loads: 'One more team at once!' }[m.id]
      hud.say(name, 'good')
      mine()?.hero.bump(0.6)
    },
    gift,
    secret() {},
    treat(m) {
      S.treatAt = m.at ?? S.treatAt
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
      for (const v of views.values()) v.helping = m.what === 'team' || m.what === 'lift' ? m.team.find((x) => x.id === v.id)?.ants ?? 0 : 0
      refresh()
    },
    emote: ({ id, emote }) => o.onEmote?.(views.get(id), emote),
    snap(m) {
      resetPlayer({ x: m.x, y: Math.max(0.05, m.y), z: m.z }, m.yaw ?? player.facing)
      if (m.home) syncYawToPlayer()
    },
    knobs(k) {
      S.knobs = k
      o.onKnobs(k)
      refresh()
    },
  }

  function freeAnts() {
    const v = mine()
    if (!v || !S.me) return 0
    return 1 + S.me.ants - [...v.colony.carried()].reduce((n, l) => n + l.ants, 0) - (v.helping ?? 0)
  }
  // Who would take this piece now, as the server will decide it too.
  function planFor(need) {
    const v = mine()
    return R.liftPlan(S.me, { need, free: freeAnts(), carrying: v.colony.loads.length > 0, busy: v.helping > 0, teams: v.colony.hauls.length })
  }
  function refresh() {
    if (!S.me) return
    hud.set(S.me, Math.max(0, freeAnts()))
    o.windows().draw()
    const dayReady = S.me.daily.claimed.length < S.me.daily.day
    hud.badge('gift', dayReady || S.me.spin.spins > 0)
    hud.badge('index', Object.values(S.me.index).some((e) => !e.c))
    touch.setDrop((mine()?.colony.loads.length ?? 0) > 0)
    const v = mine()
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

  function findAction() {
    const p = player.position
    const now = serverNow()
    const v = mine()
    if (!v) return null
    // The Team Lift.
    if (treat.isDown(now) && Math.hypot(treat.x - p.x, treat.z - p.z) < TREAT.size + 3.5) {
      const joined = v.helping > 0
      return { key: `treat:${joined}`, kind: 'treat', title: 'TEAM LIFT', sub: joined ? 'Let go' : 'Help lift', short: joined ? 'Let go' : 'Help lift', iconHtml: ICON.treat, time: 0.25, x: treat.x + (p.x - treat.x) * 0.55, y: 3.2, z: treat.z + (p.z - treat.z) * 0.55 }
    }
    let best = null
    let bestD = Infinity
    for (const it of foods.items.values()) {
      if (!foods.landed(it)) continue
      const dx = it.x - p.x
      const dz = it.z - p.z
      const edge = Math.hypot(dx, dz) - it.size
      if (edge > REACH.lift - 1) continue
      // What is in front wins, and what can be lifted wins over what can not.
      const ahead = (dx * Math.sin(player.facing) + dz * Math.cos(player.facing)) / (Math.hypot(dx, dz) || 1)
      const need = R.antsFor(it.kg, R.strength(S.me))
      const d = edge - ahead * 1.3 + (planFor(need).how ? 0 : 1.2)
      if (d < bestD) {
        bestD = d
        best = { it, need }
      }
    }
    const nest = plots.plots[v.info.plot].nest
    const dn = Math.hypot(nest.x - p.x, nest.z - p.z)
    if (dn < 5.4 && (!best || dn - 2.6 < bestD + 1.2)) {
      const full = S.me.ants >= R.antLimit(S.me.level)
      const cost = R.antCost(S.me.ants)
      const poor = S.me.cookies < cost
      const max = full && S.me.level >= 25
      return {
        key: 'nest', kind: 'nest', title: max ? 'Colony is full' : full ? 'Nest is full' : `${short(cost)}${icon('cookie')}`, sub: max ? '100 ants!' : full ? `Reach level ${S.me.level + 1}` : poor ? `${short(cost - S.me.cookies)} more needed` : 'Hatch Ant',
        short: full ? 'Full' : 'Hatch', bad: full || poor, iconHtml: ICON.egg, time: 0.42, again: true, x: nest.x, y: 1.7, z: nest.z,
      }
    }
    if (best) {
      const { it, need } = best
      const plan = planFor(need)
      const heavy = plan.why === 'heavy'
      const wait = !plan.how && !heavy ? plan.why : null // 'hands' or 'busy'
      const more = plan.need
      const f = FOODS[it.type]
      return {
        key: `food:${it.id}`, kind: 'food', it, need: more, lifters: need, how: plan.how, heavy, wait,
        title: `${it.golden ? 'Golden ' : ''}${f.name}`.toUpperCase(), sub: wait === 'hands' ? 'Deliver first' : wait ? 'Ants are busy' : heavy ? `${more} more ant${more > 1 ? 's' : ''}` : plan.how === 'team' ? 'Send home' : 'Carry', short: wait === 'hands' ? 'Full' : wait ? 'Busy' : heavy ? `+${more} ants` : plan.how === 'team' ? 'Send' : 'Carry',
        bad: !plan.how, iconHtml: `<img src="${foodPicture(it.type)}" alt="">`, time: LIFT_HOLD + Math.min(0.7, it.kg / 700), x: it.x, y: it.size * 0.8, z: it.z,
      }
    }
    for (const s of AREA.secrets) {
      if (S.me.secrets.includes(`${AREA.id}:${s.id}`) || Math.hypot(s.x - p.x, s.z - p.z) > REACH.secret) continue
      return { key: `secret:${s.id}`, kind: 'secret', id: s.id, title: '???', sub: 'Look inside', short: 'Look', iconHtml: ICON.secret, time: 0.7, x: s.x, y: 1.6, z: s.z }
    }
    return null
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
      const load = { id: it.id, type: it.type, kg: it.kg, golden: it.golden, value: R.foodValue(it.type, it.kg, it.golden), ants: R.antsFor(it.kg, R.strength(S.me)), radius: it.size }
      S.pending.set(it.id, { id: it.id, type: it.type, kg: it.kg, x: it.x, z: it.z, r: it.r, g: it.golden ? 1 : 0 })
      if (a.how === 'team') {
        const way = routeHome(AREA, v.info.plot, it.x, it.z, R.moundRadius(S.me.level))
        v.colony.addHaul(load, { ...way, at: serverNow(), speed: R.haulSpeed(S.me, S.knobs) }, it, serverNow())
        if (S.me.stats.delivered < 4) hud.say('Your ants take it home. Find more food!', 'good')
      } else v.colony.addLoad(load, { x: it.x, z: it.z, r: it.r })
      drawTag(v)
      liftEffects(v, it)
      send('lift', { id: it.id })
      refresh()
    } else if (a.kind === 'nest') {
      if (a.bad) {
        audio.play('no', { vol: 0.5 })
        return hud.say(S.me.ants >= R.antLimit(S.me.level) ? NO_TEXT.limit : `${short(R.antCost(S.me.ants) - S.me.cookies)} more ${icon('cookie')} needed`, 'bad')
      }
      plots.shakeEgg(v.info.plot, 0.3)
      send('hatch')
    } else if (a.kind === 'treat') {
      send('treat', { on: !(v.helping > 0) })
      v.hero.bump(-0.5)
      audio.play('pop', { vol: 0.6 })
    } else if (a.kind === 'secret') send('secret', { id: a.id })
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

    if (!inputState.action || !a) spent = spent && inputState.action
    if (!a || a.key !== holdKey) {
      hold = 0
      holdKey = a?.key ?? ''
    }
    const holding = !!a && inputState.action && !spent
    v.colony.rush = null
    v.hero.strain += ((holding && a.kind === 'food' ? 1 : v.helping ? 0.6 : 0) - v.hero.strain) * Math.min(1, dt * 12)
    let k = 0
    if (holding) {
      hold += dt
      k = Math.min(1, hold / a.time)
      if (a.kind === 'food' && !a.wait) {
        // One place in the ring is the player's, unless a team does it alone.
        const need = Math.min(a.lifters, freeAnts()) + (a.how === 'team' ? 1 : 0)
        v.colony.rush = { x: a.it.x, z: a.it.z, radius: a.it.size, ants: need }
        a.it.shake = a.heavy ? 0.45 + 0.3 * Math.sin(t * 13) : 0.2 + k
        if (t - strainAt > 0.24) {
          strainAt = t
          audio.play('strain', { vol: 0.28 + k * 0.3, rate: 0.9 + k * 0.5 })
          fx.burst({ x: a.it.x, y: 0.15, z: a.it.z, n: 3, colors: ['#d9c19a'], shape: 'puff', speed: 2.5, up: 1, size: 0.7, life: 0.4, drag: 3, spread: a.it.size })
        }
        if (a.heavy) {
          // They try, and they show how many are missing.
          k = Math.min(0.62, k * 0.75) + Math.sin(t * 40) * 0.02
          if (hold > 0.85) {
            spent = true
            hold = 0
            audio.play('no', { vol: 0.6 })
            hud.say(`Too heavy! ${a.need} more ant${a.need > 1 ? 's' : ''} needed`, 'bad')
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
    if (v.helping && (treat.isDown(serverNow()) || treat.info?.liftAt)) v.colony.rush = { x: treat.x, z: treat.z, radius: TREAT.size * 0.8, ants: v.helping }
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
    return best ? { x: best.x, y: 0.6, z: best.z } : null
  }

  // --- Food labels: the nearest six ------------------------------------------------------------------------------------
  const pool = Array.from({ length: COARSE_POINTER ? 5 : 6 }, () => Object.assign(labels.make('food', `<div class="name"></div><div class="kg">${icon('weight')}<span></span></div>`), { near: 13, far: 34, id: 0 }))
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
    const can = freeAnts()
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
      l.el.classList.toggle('heavy', R.antsFor(it.kg, R.strength(S.me)) > can)
      l.x = it.x
      l.y = it.size * 1.75 + 0.75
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
    if (!tLabel.on) return
    let force = 0
    for (const m of i.team) force += m.ants * (views.get(m.id)?.info.str ?? 5)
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
  function guideTarget() {
    const v = mine()
    const me = S.me
    hint = ''
    const first = me.stats.delivered === 0
    if (v.colony.loads.length) {
      if (first) hint = 'Carry it home'
      return plots.plots[v.info.plot].mound
    }
    const cost = R.antCost(me.ants)
    if (me.ants < 3 && me.cookies >= cost && me.ants < R.antLimit(me.level)) {
      hint = me.ants === 0 ? 'Hatch your first ant' : ''
      return plots.plots[v.info.plot].nest
    }
    if (me.ants < 2) {
      let best = null
      let bd = Infinity
      for (const it of foods.items.values()) {
        if (!foods.landed(it) || R.antsFor(it.kg, R.strength(me)) > 1 + me.ants) continue
        const d = Math.hypot(it.x - player.position.x, it.z - player.position.z) + (it.type === 'crumb' ? 0 : 6)
        if (d < bd) {
          bd = d
          best = it
        }
      }
      if (first) hint = 'Pick up the crumb'
      return best
    }
    return null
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
    const m = { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, z: Math.round(p.z * 100) / 100, r: Math.round(player.facing * 100) / 100, s: Math.round(speed * 10) / 10, f: player.grounded ? 0 : 1 }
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
    const used = v.colony.loads.reduce((n, l) => n + l.ants, 0)
    player.speedScale = R.speedBonus(S.me) * R.loadSpeed(used, 1 + S.me.ants) * (S.knobs.moveSpeed ?? 1)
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
    if (v.colony.loads.length && !v.flown && !S.pending.size && R.onPlot(AREA, S.plot, p.x, p.z, REACH.plotPad)) {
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
    let steps = 0
    for (const w of views.values()) {
      w.update(dt, t, now, serverNow())
      const s = w.state
      if (!w.local) w.colony.rush = w.helping && treat.info ? { x: treat.x, z: treat.z, radius: TREAT.size * 0.8, ants: w.helping } : null
      const loud = quiet(w)
      if (w.hero.stepped && loud > 0.3) {
        const heavy = w.colony.biggest
        fx.one({ x: s.x - Math.sin(s.yaw) * 0.8 + (Math.random() - 0.5) * 1.6, y: s.y + 0.12, z: s.z - Math.cos(s.yaw) * 0.8, vy: 0.7, size: 0.45 + heavy * 0.1, life: 0.42, color: '#e6d6b4', shape: 'puff', drag: 2 })
        audio.play(heavy > 1.4 ? 'thud' : 'step', { vol: (w.local ? 0.24 : 0.12) * loud * (1 + heavy * 0.2), rate: heavy > 1.4 ? 1.5 - Math.min(0.7, heavy * 0.12) : 1, vary: 0.12 })
        if (w.colony.count > 4 && Math.random() < 0.6) {
          const i = (Math.random() * w.colony.count) | 0
          fx.one({ x: w.colony.x[i], y: 0.1, z: w.colony.z[i], vy: 0.5, size: 0.5, life: 0.4, color: '#e6d6b4', shape: 'puff', drag: 2 })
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
    arrow.update(dt, t, v.state, to)
    if (hintEl.textContent !== hint) hintEl.textContent = hint
    foods.update(dt, t, allColonies(), camera, blob)
    swarm.update(camera)
    life.update(dt, t, v.state, goldenItems())
    hud.update(dt, serverNow())
  }
  const blob = (x, z, size) => swarm.blob(x, z, size)
  function* allColonies() {
    for (const v of views.values()) yield v.colony
  }
  const goldList = []
  function goldenItems() {
    goldList.length = 0
    for (const it of foods.items.values()) if (it.golden) goldList.push(it)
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
    freeAnts,
  }
}
