// The journey on the client: which zone is shown, gates and their films, attackers, eggs, workbenches, Burrows,
// hazards, hearts, and where the arrow leads. client.js owns the players, the food and the messages' order.
import { AREAS, ANTS, DRINKS, EGGS, FIGHT, FOES, FOODS, GATES, ITEMS, LINK, REACH, TIERS } from './game/data.js'
import * as J from './game/journey.js'
import * as R from './game/rules.js'
import { arrival, hazardAt, nearLamp } from './game/sim.js'
import { burrowMouth } from './game/route.js'
import { here, ground } from './area.js'
import { COARSE_POINTER, REDUCED_MOTION } from './config.js'
import { addShake, setFight, setYaw } from './camera.js'
import { freeze, inputState } from './input.js'
import { launch, player, resetPlayer } from './player.js'
import { ICON, icon, short } from './ui/icons.js'
import { antPictureOf, eggPictureOf, foePictureOf } from './ui/thumb.js'
import { gateYaw } from './world/zone.js'
import { lookOf } from './ant/special.js'

const DIRT = ['#8d5a35', '#6b3d20', '#a5683a', '#c98a5a']
const CONFETTI = ['#ff4b5c', '#ffd23f', '#3d9bff', '#7be04a', '#ff7ac6', '#b06bff']
const VERB = { dig: 'Dig through', push: 'Push it away', gnaw: 'Gnaw through', climb: 'Climb up', key: 'Unlock', gear: 'Turn the gears', bell: 'Ring the bell' }
const NEED_WORD = { ants: 'ants', key: 'key', gears: 'Brass Gears', fuses: 'Fuses', farside: 'Opens from the other side' }
const img = (src) => `<img src="${src}" alt="">`

export function createJourney(o) {
  const { S, send, mine, serverNow, hud, fx, audio, labels, world, foes, foods, scenes, plots, swarm } = o
  const J_ = { hearts: FIGHT.hearts, fightId: 0, danger: 0, cold: 0, travelling: 0, want: null, spin: 0 }
  let gateFilm = null

  // --- Zones -----------------------------------------------------------------------------------------------
  // Shows a zone: called with every welcome and `area` message.
  function show(m) {
    const area = AREAS[m.area]
    foes.clear()
    world.load(m.area)
    const carried = [...o.views.values()].flatMap((v) => [...v.colony.carried()].map((l) => l.type))
    foods.setZone([...area.foods, area.trophyFood], carried)
    for (const f of m.foes ?? []) foes.add(f)
    for (const s of m.spots ?? []) foes.spots.set(s.id, s)
    world.setOpen(S.me.gates)
    gateLabels()
    J_.fightId = 0
    J_.cold = 0
    audio.setZone(area.music)
    hud.zone(area.name, area.n)
  }
  const on = {
    area(m) {
      J_.travelling = 0
      if (m.first) J_.arrived = performance.now()
      const film = gateFilm
      gateFilm = null
      o.enter(m)
      const area = AREAS[m.area]
      resetPlayer({ x: m.at[0], y: m.at[1] + 0.05, z: m.at[2] }, m.at[3])
      setYaw(m.at[3] + Math.PI)
      scenes.fade(false, 0.45)
      if (m.first) {
        audio.play('newzone', { vol: 0.9, vary: 0 })
        audio.duck(2.2)
        reveal(m, area)
        setTimeout(() => o.say(`${area.name} is in your Index now`, 'good'), 3400)
      } else scenes.name(area.name)
      film?.done?.()
    },
    found({ burrow }) {
      // After the first look at the zone, not on top of its name.
      setTimeout(() => {
        audio.play('secret', { vol: 0.8, vary: 0 })
        hud.big('Burrow found!', 'Bring food here, or travel from it', 'found')
      }, performance.now() - (J_.arrived ?? -1e9) < 1500 ? 3700 : 0)
      const m = burrowMouth(AREAS[burrow])
      if (burrow === here.area.id) fx.burst({ x: m.x, y: ground(m.x, m.z) + 2, z: m.z, n: 30, colors: CONFETTI, shape: 'paper', speed: 6, up: 11, gravity: 12, size: 0.4, life: 1.8, spin: 8 })
    },
    gate({ id, link }) {
      const g = world.gate(link)
      if (!g) return
      if (id === S.id) return // the film is running since the button was let go
      // Somebody else digs: dust, but their own gate only.
      fx.burst({ x: g.x, y: g.y + 1, z: g.z, n: 24, colors: DIRT, shape: 'disc', speed: 6, up: 8, gravity: 20, size: 0.4, life: 1, spread: 3 })
      audio.play('dig', { vol: 0.4 })
    },

    // --- Attackers ---
    foes({ f }) {
      for (const [id, x, z, yaw, s, hp] of f) {
        const e = foes.list.get(id)
        if (!e) continue
        if (e.s === 0 && s === 1) notice(e)
        if (hp < e.hp - 0.0005) bitten(e, e.hp - hp)
        Object.assign(e, { tx: x, tz: z, tyaw: yaw, s, hp })
      }
    },
    strike(m) {
      const f = foes.list.get(m.id)
      if (!f) return
      const a = f.k.attacks.find((x) => x.id === m.a)
      f.strike = { ...a, ...m }
      f.tyaw = m.yaw
      foes.mark({ shape: a.shape, x: m.x, z: m.z, yaw: m.yaw, r: a.r, len: a.len, w: a.w, at: m.at, hit: m.hit })
      const d = Math.hypot(player.position.x - m.x, player.position.z - m.z)
      audio.play('warn', { vol: Math.max(0.15, 0.8 - d / 40), vary: 0.03 })
      setTimeout(() => lands(f, a, m), Math.max(0, m.hit - serverNow()))
    },
    foe(m) {
      let f = foes.list.get(m.id)
      if (m.what === 'down') {
        if (!f) return
        f.down = 0.001
        f.s = 6
        f.hp = 0
        f.back = m.back
        const near = Math.hypot(f.x - player.position.x, f.z - player.position.z) < 30
        audio.play('beaten', { vol: near ? 0.9 : 0.3, vary: 0 })
        fx.burst({ x: f.x, y: f.y + 2, z: f.z, n: 40, colors: ['#fff3b0', '#ffd23f', '#ffffff'], shape: 'star', speed: 8, up: 9, gravity: 7, size: 0.7, life: 1.3, spin: 5, glow: 1.4 })
        fx.burst({ x: f.x, y: f.y + 1, z: f.z, n: 14, colors: ['#ffffff'], shape: 'puff', speed: 6, up: 2, size: 2.4, life: 0.7, drag: 3 })
        if (near && f.guard) {
          o.slow(0.4)
          addShake(0.5)
        }
        if (J_.fightId === m.id) J_.fightId = 0
      } else {
        if (f) {
          foes.root.remove(f.mesh)
          f.mesh.material.dispose()
        }
        f = foes.add(m)
        fx.burst({ x: f.x, y: f.y + 1, z: f.z, n: 12, colors: ['#e8d3b0'], shape: 'puff', speed: 4, up: 1.5, size: 1.6, life: 0.6, drag: 3 })
      }
    },
    hit(m) {
      const v = o.views.get(m.id)
      if (!v) return
      fx.burst({ x: v.state.x, y: v.state.y + 1.6, z: v.state.z, n: 9, colors: ['#ff4b5c', '#ffffff'], shape: 'star', speed: 6, up: 5, gravity: 12, size: 0.5, life: 0.5, spin: 6 })
      v.hero.bump(0.8)
      if (!v.local) return
      J_.hearts = m.hearts
      J_.danger = 6
      hud.hearts(m.hearts, R.heartsOf(S.me), true)
      audio.play('hurt', { vol: 0.9 })
      addShake(0.6)
      o.freezeFrame(0.05)
      if (m.slow) J_.slowUntil = performance.now() + m.slow * 1000
      if (m.grab) o.say('Your food was grabbed!', 'bad')
      if (m.by > 0) {
        const f = foes.list.get(m.by)
        if (f) {
          const d = Math.hypot(player.position.x - f.x, player.position.z - f.z) || 1
          player.velocity.x += ((player.position.x - f.x) / d) * 14
          player.velocity.z += ((player.position.z - f.z) / d) * 14
        }
      } else if (m.by === -1) o.say('Too cold! Warm up at a lamp', 'bad')
      try {
        navigator.vibrate?.(40)
      } catch {
        // Not allowed here.
      }
    },
    ko({ id }) {
      const v = o.views.get(id)
      if (!v) return
      fx.burst({ x: v.state.x, y: v.state.y + 1.5, z: v.state.z, n: 14, colors: ['#ffe27a'], shape: 'star', speed: 5, up: 7, gravity: 9, size: 0.6, life: 1.1, spin: 5 })
      if (!v.local) return
      freeze('down', true)
      audio.play('ko', { vol: 0.9, vary: 0 })
      hud.big('Knocked out!', 'Only the load is lost', 'found')
      setTimeout(() => scenes.fade(true, 0.6), 1200)
      setTimeout(() => freeze('down', false), 5000) // whatever happens
    },
    hearts({ n }) {
      J_.hearts = n
      hud.hearts(n, R.heartsOf(S.me))
    },
    // Awake again at the Burrow.
    awake() {
      freeze('down', false)
      scenes.fade(false, 0.5)
      J_.hearts = R.heartsOf(S.me)
      hud.hearts(J_.hearts, J_.hearts)
    },

    // --- Things to pick, eggs, drinks ---
    spot(m) {
      if (!m.gone) return foes.spots.set(m.id, m)
      const s = foes.spots.get(m.id)
      foes.spots.delete(m.id)
      if (s) fx.burst({ x: s.x, y: ground(s.x, s.z) + 1, z: s.z, n: 12, colors: [ITEMS[s.item].color, '#ffffff'], shape: 'star', speed: 4, up: 6, gravity: 6, size: 0.45, life: 0.7, spin: 5 })
    },
    hatched(m) {
      hatchFilm(m)
    },
    eggs(m) {
      // Somebody else hatched here.
      const e = here.area.egg
      if (!e) return
      const best = m.kinds.map((k) => ANTS[k]).sort((a, b) => b.takes - a.takes)[0]
      world.shakeEgg = 0.6
      fx.burst({ x: e.x, y: ground(e.x, e.z) + 3, z: e.z, n: best.takes * 5, colors: [TIERS[best.tier].color, '#ffffff'], shape: 'star', speed: 6, up: 9, gravity: 7, size: 0.6, life: 1.2, spin: 5, glow: best.takes > 7 ? 1.6 : 0 })
      if (best.takes >= 8) o.say(`${o.nameOf(m.id)} hatched a ${best.name}!`, 'gold')
    },
    drank({ id, d }) {
      const v = o.views.get(id)
      if (!v) return
      const c = DRINKS[d].color
      v.colony.crown = 1.35
      for (let i = 0; i < 5; i++) setTimeout(() => {
        const s = v.state
        fx.burst({ x: s.x - Math.sin(s.yaw) * i * 2, y: s.y + 1, z: s.z - Math.cos(s.yaw) * i * 2, n: 10, colors: [c, '#ffffff'], shape: 'ring', speed: 3, up: 4, gravity: -1, size: 0.6, life: 0.8 })
      }, i * 70)
      if (v.local) {
        audio.play('gulpdrink', { vol: 0.9, vary: 0 })
        v.hero.bump(-0.8)
        o.say(`${DRINKS[d].name}: ${DRINKS[d].text}`, 'good')
      }
    },
    brewing({ brew }) {
      audio.play('craft', { vol: 0.8, vary: 0 })
      const b = here.area.bench
      if (b) fx.burst({ x: b.x, y: ground(b.x, b.z) + 5, z: b.z, n: 18, colors: [DRINKS[brew.d].color, '#ffffff'], shape: 'ring', speed: 3, up: 6, gravity: -2, size: 0.6, life: 1.2 })
    },
    brewed({ list }) {
      audio.play('cork', { vol: 0.8, vary: 0 })
      for (const b of list) o.say(`${b.n > 1 ? `${b.n}x ` : ''}${DRINKS[b.d].name} is ready!`, 'good')
      hud.newItem('bag')
    },
  }

  // --- Films ---------------------------------------------------------------------------------------------------
  // Digging and the other ways to open a gate. The server has been asked already; the film only shows it.
  function openFilm(link) {
    const g = world.gate(link.id)
    const v = mine()
    if (!g || !v) return
    const out = { x: Math.sin(g.yaw), z: Math.cos(g.yaw) }
    const side = { x: Math.cos(g.yaw), z: -Math.sin(g.yaw) }
    const at = (f, s, y) => [g.x + out.x * f + side.x * s, g.y + y, g.z + out.z * f + side.z * s]
    const spot = at(6, 1.5, 0.05)
    resetPlayer({ x: spot[0], y: ground(spot[0], spot[2]) + 0.05, z: spot[2] }, g.yaw + Math.PI)
    let travelled = false
    let step = 0
    const travel = () => {
      if (travelled) return
      travelled = true
      scenes.fade(true, 0.3)
      setTimeout(() => {
        send('travel', { gate: link.id })
        J_.travelling = performance.now()
      }, 300)
    }
    const small = REDUCED_MOTION
    gateFilm = { link }
    g.moving = true
    audio.duck(4.5, 0.55)
    audio.play('drums', { vol: 0.8, vary: 0 })
    scenes.play({
      seconds: small ? 1.2 : 4.7,
      shot: (camera, t) => {
        if (t < 3.1) scenes.glide(camera, at(15, 8, 3), at(12, 5, 2.2), t / 3.1, at(0, 0, 3.2))
        else scenes.glide(camera, at(12, 5, 2.2), at(-3, 0, 3.4), (t - 3.1) / 1.5, at(-9, 0, 4.4 + (t - 3.1)))
      },
      update(t, dt) {
        const k = Math.min(1, Math.max(0, (t - 0.5) / 2.5))
        g.open = small ? 1 : k
        world.poseGate(g)
        v.colony.rush = { x: g.x + out.x * 1.6, z: g.z + out.z * 1.6, radius: 3.2, ants: 100, climb: link.kind === 'climb' ? 6 : 0.8 }
        v.hero.strain = 1
        if (k > 0 && k < 1) {
          if (Math.random() < dt * 26) fx.burst({ x: g.x + side.x * (Math.random() - 0.5) * 8, y: g.y + 0.5 + Math.random() * 3, z: g.z + side.z * (Math.random() - 0.5) * 8, n: 5, colors: link.kind === 'dig' ? DIRT : ['#d8c4a0', '#a8a4b8', '#fff3c0'], shape: 'disc', speed: 7, up: 8, gravity: 22, size: 0.42, life: 0.9, spread: 1 })
          const s = Math.floor(k * 3)
          if (s !== step) {
            step = s
            addShake(0.7)
            audio.play('dig', { vol: 0.95, rate: 0.9 + s * 0.12 })
            fx.burst({ x: g.x, y: g.y + 2, z: g.z, n: 26, colors: DIRT, shape: 'disc', speed: 10, up: 11, gravity: 22, size: 0.6, life: 1.1, spread: 3 })
            fx.burst({ x: g.x, y: g.y + 1, z: g.z, n: 9, colors: ['#e8d3b0'], shape: 'puff', speed: 6, up: 2, size: 3, life: 0.8, drag: 3, spread: 3 })
          }
        }
        if (k >= 1 && step < 9) {
          step = 9
          audio.play('through', { vol: 0.95, vary: 0 })
          fx.burst({ x: g.x - out.x * 2, y: g.y + 4, z: g.z - out.z * 2, n: 34, colors: ['#fff6c8', '#ffffff'], shape: 'star', speed: 9, up: 6, gravity: 2, size: 0.8, life: 1, spin: 4, glow: 1.8 })
        }
        if (t > (small ? 0.8 : 4.2)) travel()
      },
      end() {
        g.moving = false
        g.open = 1
        world.poseGate(g)
        v.colony.rush = null
        travel()
      },
    })
  }
  // The first look at a zone.
  function reveal(m, area) {
    const [x, , z, yaw] = m.at
    const f = { x: Math.sin(yaw), z: Math.cos(yaw) }
    const s = { x: Math.cos(yaw), z: -Math.sin(yaw) }
    const y = ground(x, z)
    const p = (a, b, h) => [x + f.x * a + s.x * b, y + h, z + f.z * a + s.z * b]
    if (REDUCED_MOTION) return scenes.name(area.name, 'A new place!')
    scenes.play({ seconds: 3.4, shot: (camera, t) => scenes.glide(camera, p(-3, -3, 5), p(5, 3, 13), t / 3.4, p(30, 0, 3)), end: () => {} })
    scenes.name(area.name, 'A new place!')
  }

  // Hatching: wobble, three cracks, light, burst, the ant's pose, its card. Three seconds at most.
  const card = document.createElement('div')
  card.className = 'hatchcard'
  document.body.append(card)
  function hatchFilm(m) {
    const e = here.area.egg
    const best = [...m.ants].sort((a, b) => ANTS[b.k].takes - ANTS[a.k].takes)[0]
    const a = ANTS[best.k]
    const tier = TIERS[a.tier]
    const again = J_.auto || m.ants.length > 1
    if (!e) return showCard(m)
    const y = ground(e.x, e.z)
    const p = player.position
    const d = Math.hypot(p.x - e.x, p.z - e.z) || 1
    // From the side, so the player's own ants are not in the way: the side with more room.
    const f = { x: -(p.z - e.z) / d, z: (p.x - e.x) / d }
    if (Math.hypot(e.x + f.x * 14, e.z + f.z * 14) > Math.hypot(e.x - f.x * 14, e.z - f.z * 14)) {
      f.x *= -1
      f.z *= -1
    }
    const speed = again ? 1.7 : 1
    let step = 0
    J_.shown = { ants: m.ants, born: false }
    scenes.play({
      seconds: (again ? 1.5 : 2.9),
      canSkip: true,
      shot: (camera, t) => {
        const near = Math.min(1, t * 1.4)
        scenes.glide(camera, [e.x + f.x * 14, y + 6, e.z + f.z * 14], [e.x + f.x * 10.5, y + 4, e.z + f.z * 10.5], near, [e.x, y + 1.7, e.z])
      },
      update(t, dt) {
        const u = t * speed
        if (u < 1.5) {
          world.shakeEgg = 0.1
          const s = Math.floor(u / 0.45)
          if (s !== step && s <= 3) {
            step = s
            audio.play('crack', { vol: 0.8, rate: 0.9 + s * 0.2, vary: 0 })
            audio.play('coin', { vol: 0.5, rate: 0.7 + s * 0.22, vary: 0 })
            fx.burst({ x: e.x, y: y + 2.8, z: e.z, n: 5 + s * 3, colors: [tier.color, '#ffffff'], shape: 'paper', speed: 5, up: 5, gravity: 16, size: 0.4, life: 0.7, spin: 8, spread: 1.2 })
            addShake(0.15 * s)
          }
        } else if (step < 9) {
          step = 9
          world.egg.visible = false
          o.life.flash(e.x, e.z, y)
          audio.play(a.tier === 'mythic' ? 'mythic' : a.takes >= 5 ? 'rare' : 'hatch', { vol: 0.9, vary: 0 })
          fx.burst({ x: e.x, y: y + 2.6, z: e.z, n: 20 + a.takes * 4, colors: [...EGGS[m.egg].look, tier.color], shape: 'petal', speed: 9, up: 10, gravity: 20, size: 0.7, life: 1.1, spin: 9 })
          fx.burst({ x: e.x, y: y + 2.6, z: e.z, n: 14 + a.takes * 2, colors: [tier.color, '#ffffff'], shape: 'star', speed: 7, up: 8, gravity: 5, size: 0.7, life: 1.2, spin: 5, glow: 1.6 })
          if (a.takes >= 8) fx.burst({ x: e.x, y: y + 4, z: e.z, n: 50, colors: CONFETTI, shape: 'paper', speed: 9, up: 13, gravity: 12, size: 0.5, life: 2.2, spin: 9 })
          J_.born = { k: best.k, x: e.x + f.x * 3.6, z: e.z + f.z * 3.6, y, yaw: Math.atan2(f.x, f.z), t: 0 }
          showCard(m)
        }
        if (J_.born) J_.born.t += dt
      },
      end() {
        if (step < 9) showCard(m)
        if (world.egg) world.egg.visible = true
        J_.born = null
        setYaw(player.facing + Math.PI)
        if (best.fresh && a.takes >= 5) audio.duck(1.4)
      },
    })
  }
  let cardTimer = 0
  function showCard(m) {
    const list = m.ants
    const head = list.length > 1 ? list.map((x) => {
      const a = ANTS[x.k]
      return `<div class="mini" style="--rare:${TIERS[a.tier].color}">${img(antPictureOf(x.k))}<b>${a.name}</b><small>${TIERS[a.tier].name}</small></div>`
    }).join('') : (() => {
      const a = ANTS[list[0].k]
      const fits = R.plainAnts(S.me) >= a.takes
      return `<b class="n">${a.name}</b><em style="color:${TIERS[a.tier].color}">${TIERS[a.tier].name}${list[0].fresh ? ' · New!' : ''}</em><p>${icon('ant')} Takes ${a.takes} ants ${icon('weight')} Lifts like ${(Math.floor(a.lift * 10) / 10).toFixed(1)}</p>${a.talent ? `<p class="talent">${o.talentText(a.talent)}</p>` : ''}${fits ? '' : `<p class="warn">Needs ${a.takes} plain ants, you have ${R.plainAnts(S.me)}</p>`}`
    })()
    card.innerHTML = `<div class="${list.length > 1 ? 'many' : 'one'}">${head}</div>`
    card.classList.add('show')
    clearTimeout(cardTimer)
    cardTimer = setTimeout(() => card.classList.remove('show'), J_.auto ? 1500 : 3800)
    hud.newItem('ants')
    if (!S.me.guideTeam && S.me.team.length === 0) J_.teach = performance.now() + 2600
  }

  // --- Reactions to attackers ------------------------------------------------------------------------------------------
  const zzz = labels.make('alarm', '!')
  zzz.near = 60
  zzz.far = 90
  let alarm = 0
  function notice(f) {
    Object.assign(zzz, { x: f.x, y: f.y + f.size * 2.4, z: f.z })
    alarm = 0.8
    audio.play('notice', { vol: 0.7, vary: 0 })
  }
  let popAt = 0
  function bitten(f, part) {
    f.flash = 1
    f.squashV += 3
    const now = performance.now()
    if (now - popAt < 90) return
    popAt = now
    const a = Math.random() * 6.28
    fx.burst({ x: f.x + Math.cos(a) * f.size * 0.7, y: f.y + f.size * (0.5 + Math.random() * 0.7), z: f.z + Math.sin(a) * f.size * 0.7, n: 4, colors: ['#ffffff', '#ffe27a'], shape: 'star', speed: 4, up: 4, gravity: 10, size: 0.45, life: 0.4, spin: 8 })
    if (Math.hypot(f.x - player.position.x, f.z - player.position.z) < 30) audio.play('bite', { vol: 0.45, rate: 0.9 + Math.random() * 0.4 })
    if (part > 0.03) o.freezeFrame(0.03)
  }
  function lands(f, a, m) {
    if (!foes.list.has(f.id) || f.down) return
    const x = a.shape === 'line' ? m.x + Math.sin(m.yaw) * a.len * 0.6 : m.x
    const z = a.shape === 'line' ? m.z + Math.cos(m.yaw) * a.len * 0.6 : m.z
    const y = ground(x, z)
    const d = Math.hypot(player.position.x - x, player.position.z - z)
    audio.play(a.shape === 'line' ? 'whoosh' : 'slam', { vol: Math.max(0.1, 0.9 - d / 40) })
    if (d < 22) addShake(0.4 - d / 60)
    if (a.shape === 'circle') {
      fx.burst({ x, y: y + 0.3, z, n: 16, colors: ['#e8d3b0'], shape: 'puff', speed: 4 + a.r, up: 1.5, size: 1.6, life: 0.6, drag: 3, spread: a.r * 0.4 })
      fx.burst({ x, y: y + 0.3, z, n: 10, colors: DIRT, shape: 'disc', speed: 6, up: 8, gravity: 22, size: 0.36, life: 0.8, spread: a.r * 0.4 })
    } else {
      const c = { web: '#ffffff', tongue: '#ff7a9a', sting: '#ffe04a' }[a.id] ?? '#e8d3b0'
      for (let i = 1; i < 9; i++) fx.one({ x: m.x + Math.sin(m.yaw) * a.len * (i / 9), y: y + 1, z: m.z + Math.cos(m.yaw) * a.len * (i / 9), size: 1.3, life: 0.35, color: c, shape: a.id === 'web' ? 'ring' : 'puff', drag: 1 })
    }
  }

  // --- What can be done here ---------------------------------------------------------------------------------------------
  // Adds { d: distance, ... } for everything of the journey in reach.
  function actions(list) {
    const p = player.position
    const a = here.area
    const me = S.me
    // Attackers first: they do not wait.
    for (const f of foes.list.values()) {
      if (f.down) continue
      const d = Math.hypot(f.x - p.x, f.z - p.z) - f.k.size
      if (d < FIGHT.reach) list.push({ d: d - 6, key: `foe:${f.id}`, kind: 'foe', foe: f, title: f.guard ? f.k.name.toUpperCase() : f.k.name, sub: 'Fight', short: 'Fight', iconHtml: img(foePictureOf(f.kind)), time: 1e9, x: f.x, y: f.y + f.size * 0.7, z: f.z })
    }
    for (const g of world.gates) {
      const d = Math.hypot(g.x - p.x, g.z - p.z)
      if (d > REACH.gate) continue
      const to = AREAS[g.other.zone].name
      if (me.gates.includes(g.link.id)) {
        if (d > 5) continue
        list.push({ d: d - 5, key: `go:${g.link.id}`, kind: 'go', gate: g, title: to, sub: 'Go in', short: 'Go', iconHtml: ICON.go, time: 0.25, x: g.x, y: g.y + 3.4, z: g.z })
        continue
      }
      const need = J.gateNeed(me, g.link, g.side)
      const text = !need ? VERB[g.link.kind] : needText(need)
      list.push({ d: d - 5, key: `gate:${g.link.id}`, kind: 'gate', gate: g, need, bad: !!need, title: need ? to : `${g.link.need.ants ?? ''}${g.link.need.ants ? icon('ant') : ''}`, sub: text, short: need ? 'Locked' : g.link.kind === 'dig' ? 'Dig' : 'Open', iconHtml: need ? ICON.lock : ICON.go, time: 1.2, x: g.x + Math.sin(g.yaw) * 2, y: g.y + 3.4, z: g.z + Math.cos(g.yaw) * 2 })
    }
    if (a.egg) {
      const d = Math.hypot(a.egg.x - p.x, a.egg.z - p.z)
      if (d < REACH.egg) {
        const e = Object.values(EGGS).find((x) => x.zone === a.id)
        const poor = me.cookies < e.price
        list.push({ d: d - 4, key: 'egg', kind: 'egg', egg: e, bad: poor, title: `${short(e.price)}${icon('cookie')}`, sub: poor ? `${short(e.price - me.cookies)} more needed` : 'Hold: hatch<br>Tap: chances', short: poor ? 'Need more' : 'Hatch', iconHtml: img(eggPictureOf(e.id, e.look, a.n)), time: 0.6, x: a.egg.x, y: ground(a.egg.x, a.egg.z) + 2.6, z: a.egg.z, extra: 'egg' })
      }
    }
    if (a.bench) {
      const d = Math.hypot(a.bench.x - p.x, a.bench.z - p.z)
      if (d < REACH.bench) list.push({ d: d - 3, key: 'bench', kind: 'bench', title: 'WORKBENCH', sub: 'Make a drink', short: 'Craft', iconHtml: ICON.bench, time: 0.2, x: a.bench.x, y: ground(a.bench.x, a.bench.z) + 4, z: a.bench.z })
    }
    const mouth = a.burrow ? burrowMouth(a) : null
    if (mouth && me.burrows.includes(a.id)) {
      const d = Math.hypot(mouth.x - p.x, mouth.z - p.z)
      if (d < 5.5) list.push({ d: d - 1, key: 'burrow', kind: 'burrow', title: 'BURROW', sub: 'Travel', short: 'Travel', iconHtml: ICON.burrow, time: 0.2, x: a.burrow.x, y: ground(a.burrow.x, a.burrow.z) + 3, z: a.burrow.z })
    }
    return list
  }
  function needText(n) {
    if (n.why === 'key') return `The ${FOES[n.key].name} has the key`
    if (n.why === 'farside') return NEED_WORD.farside
    return `${n.have}/${n.need} ${NEED_WORD[n.why]}`
  }
  function perform(a) {
    if (a.kind === 'go') return go(a.gate)
    if (a.kind === 'gate') {
      if (a.need) {
        audio.play('no', { vol: 0.5 })
        return o.say(needText(a.need), 'bad')
      }
      send('gate', { id: a.gate.link.id })
      openFilm(a.gate.link)
    } else if (a.kind === 'egg') {
      if (a.bad) return o.poorCard(a.egg.price, 'egg')
      if (S.me.sp.length >= 150) return o.say('Your ant room is full: release or fuse some', 'bad')
      send('egg', { id: a.egg.id, n: 1, at: S.me.stats.eggs })
    } else if (a.kind === 'bench') o.windows().show('bag', 'brew')
    else if (a.kind === 'burrow') o.windows().show('travel')
  }
  // Through an open way.
  function go(g) {
    if (J_.travelling && performance.now() - J_.travelling < 3000) return
    J_.travelling = performance.now()
    audio.play('whoosh', { vol: 0.5 })
    scenes.fade(true, 0.2)
    setTimeout(() => send('travel', { gate: g.link.id }), 210)
  }
  function travel(zone) {
    o.windows().close(true)
    J_.travelling = performance.now()
    audio.play('whoosh', { vol: 0.6 })
    scenes.fade(true, 0.25)
    setTimeout(() => send('travel', { burrow: zone }), 260)
  }
  function refused() {
    J_.travelling = 0
    gateFilm = null
    scenes.fade(false)
    if (S.me) world.setOpen(S.me.gates)
  }

  // --- Labels of gates and eggs --------------------------------------------------------------------------------------
  let signs = []
  function gateLabels() {
    for (const s of signs) labels.drop(s.l)
    signs = []
    for (const g of world.gates) {
      const l = labels.make('gate')
      Object.assign(l, { x: g.x, y: g.y + (g.link.kind === 'dig' ? 8.6 : 12), z: g.z, near: 30, far: 75, min: 0.6, rank: 2 })
      signs.push({ l, g })
    }
    const a = here.area
    if (a.egg) {
      const e = Object.values(EGGS).find((x) => x.zone === a.id)
      const l = labels.make('eggsign', `<b>${e.name}</b><span>${icon('cookie')}${short(e.price)}</span>`)
      Object.assign(l, { x: a.egg.x, y: ground(a.egg.x, a.egg.z) + 6.6, z: a.egg.z, near: 26, far: 70, min: 0.6, rank: 3 })
      signs.push({ l, e })
    }
    if (a.burrow) {
      const l = labels.make('eggsign small', '<b>Burrow</b>')
      Object.assign(l, { x: a.burrow.x, y: ground(a.burrow.x, a.burrow.z) + 5, z: a.burrow.z, near: 18, far: 46, on: true, rank: 1 })
      signs.push({ l })
    }
    refreshSigns()
  }
  function refreshSigns() {
    for (const s of signs) {
      if (!s.g) {
        if (s.e) {
          s.l.on = true
          s.l.el.classList.toggle('ok', S.me.cookies >= s.e.price)
        }
        continue
      }
      const { link, side, other } = s.g
      const open = S.me.gates.includes(link.id)
      const need = open ? null : J.gateNeed(S.me, link, side)
      s.ready = !open && !need
      const n = link.need
      const line = open ? '' : need?.why === 'farside' ? icon('lock') : need && need.why !== 'ants' ? `${icon(need.why === 'key' ? 'key' : need.why === 'gears' ? 'gear' : 'fuse')}${need.need ? `${need.have}/${need.need}` : ''}` : `${icon('ant')}${Math.min(S.me.ants, n.ants)}/${n.ants}`
      const html = `<b>${AREAS[other.zone].name}</b>${line ? `<span>${line}</span>` : ''}${s.ready ? '<i class="l">!</i><i class="r">!</i>' : ''}`
      if (s.html !== html) s.l.el.innerHTML = s.html = html
      s.l.el.className = `label gate ${open ? 'open' : s.ready ? 'ready' : 'shut'}`
      s.l.on = true
    }
  }

  // --- Every frame ------------------------------------------------------------------------------------------------------
  const tr = {}
  let fightAt = 0
  let hazardSeen = new Map()
  let readyAt = 0
  let padAt = 0
  // hold = the action that is held right now, or null
  function update(dt, t, holdAction) {
    const now = serverNow()
    const v = mine()
    const p = player.position
    const a = here.area
    alarm -= dt
    zzz.on = alarm > 0
    foes.update(dt, t, now, fx)
    world.update(dt, t, now, fx)
    v.colony.crown += (1 - v.colony.crown) * Math.min(1, dt * 3)

    // Fighting: the free ants leap at it while the button is held.
    const f = holdAction?.kind === 'foe' ? holdAction.foe : null
    if (f && !f.down) {
      J_.fightId = f.id
      if (t - fightAt > 0.2) {
        fightAt = t
        o.pose()
        send('fight', { id: f.id })
      }
      v.colony.rush = { x: f.x, z: f.z, radius: f.k.size * 0.55, ants: 100, climb: f.size * 0.9 }
      J_.danger = Math.max(J_.danger, 3)
    }
    // Danger: hearts and the boss bar are shown only then.
    let boss = null
    for (const e of foes.list.values()) {
      if (e.down || (e.s === 0 && e.id !== J_.fightId)) continue
      const d = Math.hypot(e.x - p.x, e.z - p.z)
      if (d < 26 && (!boss || e.id === J_.fightId || (d < boss.d && boss.id !== J_.fightId))) boss = Object.assign(e, { d })
    }
    if (boss) J_.danger = Math.max(J_.danger, 1.5)
    J_.danger -= dt
    const full = R.heartsOf(S.me)
    hud.danger(J_.danger > 0 || J_.hearts < full, J_.hearts, full)
    hud.boss(boss && boss.hp > 0 ? { name: boss.k.name, hp: boss.shown, guard: boss.guard } : null)
    setFight(!!boss && boss.guard)
    audio.setFight(boss && boss.s >= 1 && boss.s <= 4 ? 1 : 0)
    // Bars over other attackers are not drawn: one at a time.

    // Hazards: the mark on the ground, then what happens.
    for (const h of a.hazards) {
      const [s, k] = hazardAt(h, now)
      const was = hazardSeen.get(h)
      if (s === 'warn' && was !== 'warn') {
        const start = now - k * h.warn * 1000
        foes.mark({ shape: 'circle', x: h.x, z: h.z, r: h.r, at: start, hit: start + h.warn * 1000 })
        const d = Math.hypot(h.x - p.x, h.z - p.z)
        if (d < 20) audio.play('warn', { vol: 0.35, rate: 0.8 })
      }
      if (s === 'live') hazardFx(h, dt, was !== 'live')
      hazardSeen.set(h, s)
    }
    if (hazardSeen.size > 40) hazardSeen = new Map()

    // Pads and wind move only the player.
    if (player.grounded && t > padAt && !inputState.frozen) for (const q of a.pads) if (Math.hypot(q.x - p.x, q.z - p.z) < q.r) {
      padAt = t + 0.5
      launch(q.up)
      audio.play('boing', { vol: 0.7 })
      v.hero.bump(-1)
      fx.burst({ x: q.x, y: ground(q.x, q.z) + 0.5, z: q.z, n: 12, colors: ['#ff7ac6', '#ffffff'], shape: 'ring', speed: 5, up: 4, size: 0.7, life: 0.6 })
      break
    }
    player.push.x = player.push.z = 0
    for (const w of a.winds) {
      if (Math.random() < dt * 9 * fx.scale) {
        const u = Math.random() * 6.28
        const d = Math.sqrt(Math.random()) * w.r
        fx.one({ x: w.x + Math.cos(u) * d, y: ground(w.x, w.z) + 0.6 + Math.random() * 3, z: w.z + Math.sin(u) * d, vx: w.dx * 1.6, vz: w.dz * 1.6, size: 0.5, life: 1.3, color: '#ffb7da', shape: 'petal', spin: 4, wave: 1.4, drag: 0 })
      }
      if (Math.hypot(w.x - p.x, w.z - p.z) < w.r) {
        player.push.x += w.dx
        player.push.z += w.dz
      }
    }
    if (J_.slowUntil > performance.now()) player.speedScale *= 0.55
    // Cold: the edge of the screen freezes over.
    if (a.cold) {
      const warm = R.drinkOn(S.me, 'cocoadrink') || nearLamp(a, p.x, p.z)
      J_.cold = Math.max(0, J_.cold + (warm ? -dt * 12 : dt))
      if (J_.cold > a.cold.grace) J_.cold = a.cold.grace - a.cold.every
      hud.cold(Math.min(1, J_.cold / a.cold.grace))
    } else hud.cold(0)
    hud.dark(a.look.mood === 'cave' && !R.drinkOn(S.me, 'glow'))

    // Sparkling spots are picked up by walking over them.
    for (const s of foes.spots.values()) if (!s.asked && Math.hypot(s.x - p.x, s.z - p.z) < 2.6) {
      s.asked = true
      o.pose()
      send('pick', { id: s.id })
      setTimeout(() => (s.asked = false), 1500)
    }
    // Visible drinks: speed lines, little flames, clover sparkles.
    if (Math.random() < dt * 9 * fx.scale) {
      const s = v.state
      const back = Math.random() * Math.min(9, v.colony.length)
      const at = { x: s.x - Math.sin(s.yaw) * back + (Math.random() - 0.5) * 2, y: s.y + 0.6 + Math.random() * 1.4, z: s.z - Math.cos(s.yaw) * back + (Math.random() - 0.5) * 2 }
      const fxs = S.me.fx
      if (fxs.sugar > 0 && s.speed > 5) fx.one({ ...at, vx: -Math.sin(s.yaw) * 9, vz: -Math.cos(s.yaw) * 9, size: 0.5, life: 0.3, color: '#ff9ad5', shape: 'leaf' })
      if (fxs.chili > 0) fx.one({ ...at, vy: 2.6, size: 0.55, life: 0.5, color: Math.random() < 0.5 ? '#ff5a1f' : '#ffb52e', shape: 'dot', glow: 1.8 })
      if (fxs.lucky > 0) fx.one({ ...at, vy: 1.2, size: 0.55, life: 0.8, color: '#7be04a', shape: 'star', spin: 3, glow: 1.2 })
      if (fxs.shake > 0) fx.one({ ...at, vy: 1.6, size: 0.4, life: 0.6, color: '#d8a878', shape: 'ring' })
      if (fxs.glow > 0) fx.one({ ...at, vy: 0.8, size: 0.6, life: 1.1, color: '#58ffd2', shape: 'dot', glow: 2 })
    }
    // A gate that is ready calls.
    for (const s of signs) if (s.ready) {
      const d = Math.hypot(s.g.x - p.x, s.g.z - p.z)
      s.l.shake = Math.max(s.l.shake, 0.12 + 0.1 * Math.sin(t * 9))
      if (t > readyAt && d < 45) {
        readyAt = t + 7
        audio.play('call', { vol: Math.max(0.12, 0.5 - d / 110), vary: 0 })
        if (d < 16) addShake(0.12)
      }
    }
    // The newborn special ant in its film.
    swarm.guest = J_.born ? { ...J_.born, look: lookOf(J_.born.k) } : null
    if (J_.teach && performance.now() > J_.teach && !scenes.on) {
      J_.teach = 0
      o.teach?.()
    }
    if (J_.travelling && performance.now() - J_.travelling > 5000) refused()
  }
  function hazardFx(h, dt, first) {
    const y = ground(h.x, h.z)
    const near = Math.hypot(h.x - player.position.x, h.z - player.position.z)
    if (near > 45) return
    const k = {
      sprinkler: [['#8ee9ff', '#ffffff'], 'dot', 8, 9], steam: [['#ffffff', '#dff4ff'], 'puff', 2, 11], stove: [['#ff5a1f', '#ffb52e'], 'dot', 2, 9], drip: [['#7fd0ff', '#ffffff'], 'dot', 5, 7],
      splash: [['#dffcff', '#7fd8f0'], 'dot', 5, 11], gust: [['#ffb7da', '#ffffff'], 'petal', 10, 4], plate: [['#ffffff', '#e8d3b0'], 'puff', 8, 2], shoe: [['#e8d3b0', '#ffffff'], 'puff', 11, 2],
      rubble: [['#8d5a35', '#6b3d20'], 'disc', 6, 8], icicle: [['#ffffff', '#b8e8ff'], 'star', 6, 7], dust: [['#d8d0e8', '#ffffff'], 'puff', 6, 4], vac: [['#c9d4e4', '#ffffff'], 'ring', 6, 5], train: [['#ffffff'], 'puff', 4, 3],
    }[h.kind] ?? [['#ffffff'], 'puff', 6, 4]
    if (first) {
      audio.play({ shoe: 'slam', steam: 'whoosh', gust: 'whoosh', train: 'choo', stove: 'whoosh' }[h.kind] ?? 'splash', { vol: Math.max(0.1, 0.7 - near / 45) })
      if (h.kind === 'shoe') addShake(Math.max(0, 0.8 - near / 40))
      fx.burst({ x: h.x, y: y + 0.4, z: h.z, n: 22, colors: k[0], shape: k[1], speed: k[2], up: k[3], gravity: k[1] === 'puff' ? 0 : 16, size: k[1] === 'puff' ? 1.8 : 0.5, life: 0.9, drag: k[1] === 'puff' ? 2 : 0.4, spread: h.r * 0.6 })
    } else if (Math.random() < dt * 20 * fx.scale) fx.burst({ x: h.x, y: y + 0.4, z: h.z, n: 4, colors: k[0], shape: k[1], speed: k[2], up: k[3], gravity: k[1] === 'puff' ? 0 : 16, size: k[1] === 'puff' ? 1.5 : 0.45, life: 0.7, drag: 1, spread: h.r * 0.6 })
  }

  // --- Where to go ---------------------------------------------------------------------------------------------------------
  // The nearest piece of `type` lying here, or the best this colony can lift now.
  function findFood(type = null) {
    let best = null
    let score = -1
    const can = o.freeKg()
    for (const it of foods.items.values()) {
      if (type ? it.type !== type : it.kg > can + 1e-6) continue
      const d = Math.hypot(it.x - player.position.x, it.z - player.position.z)
      const s = type ? 1 / (d + 1) : R.foodValue(it.type, it.kg, it.golden) / (30 + d)
      if (s > score) {
        score = s
        best = it
      }
    }
    return best
  }
  // A target { zone, x, z } | { zone, food } for a quest.
  function questSpot(q) {
    const home = plots.plots[mine().info.plot]
    const yard = (p) => ({ zone: 'garden', x: p.x, z: p.z })
    const at = (zone, p) => ({ zone, x: p.x, z: p.z })
    const far = J.furthest(S.me)
    switch (q.type) {
      case 'deliver': return { zone: FOODS[q.food].zone, food: q.food }
      case 'ants': return S.me.cookies >= R.antCost(S.me.ants) && S.me.ants < R.antLimit(S.me.level) ? yard(home.nest) : { zone: here.area.id, food: null }
      case 'gate': {
        const l = LINK[q.link]
        const side = l[l.from ?? 'a']
        return at(side.zone, side)
      }
      case 'egg': return at('beds', AREAS.beds.egg)
      case 'foe': {
        const z = Object.values(AREAS).find((x) => x.guard?.kind === (q.foe ?? far.guard?.kind)) ?? AREAS.beds
        return at(z.id, z.guard)
      }
      case 'drink': case 'craft': return at('beds', AREAS.beds.bench)
      case 'treat': return at('garden', AREAS.garden.middle)
      case 'burrows': {
        const z = S.me.zones.map((id) => AREAS[id]).find((x) => x.burrow && !S.me.burrows.includes(x.id))
        if (z) return at(z.id, z.burrow)
        const l = GATES[far.id].find((g) => !S.me.gates.includes(g.link.id))
        return l ? at(far.id, l.end) : null
      }
      case 'pick': {
        const s = [...foes.spots.values()][0]
        return s ? at(here.area.id, s) : null
      }
      default: return { zone: here.area.id, food: null }
    }
  }
  // Turns a target into a point of the zone the player is in: the way to the next gate when it is elsewhere.
  function lead(to) {
    if (!to) return null
    if (to.zone === here.area.id) {
      if (to.food !== undefined) return findFood(to.food)
      return to
    }
    const g = J.stepTowards(S.me, here.area.id, to.zone)
    if (g) return { x: g.end.x, z: g.end.z }
    // Not open yet: the gate on the way.
    const next = GATES[here.area.id].find((x) => !S.me.gates.includes(x.link.id) && x.other.zone === to.zone) ?? GATES[here.area.id].find((x) => !S.me.gates.includes(x.link.id) && !x.link.shortcut)
    return next ? { x: next.end.x, z: next.end.z } : null
  }

  return { state: J_, on, show, actions, perform, update, refused, travel, refreshSigns, questSpot, lead, findFood, go, needText, arrival, gateYaw, coarse: COARSE_POINTER }
}
