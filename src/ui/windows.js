// The windows: Shop, Index, Rewards, and the journey's (pages.js): Quests, My Ants, Backpack, eggs, Burrow map. A side panel on wide screens, a bottom sheet in portrait; the game
// goes on behind it. Only one is open at a time; closed by its button, a tap outside, or Escape.
import './windows.css'
import { COSMETICS, DAILY, FOODS, RARITY, SPIN, UPGRADES, VIDEO_ITEMS, ZONES, ZONE_FOODS } from '../game/data.js'
import { ownsCosmetic, speedBonus, strength, unitsToCookies } from '../game/rules.js'
import { icon, kg, short } from './icons.js'
import { cosmeticPicture, foodPicture } from './thumb.js'
import { fusable } from '../game/journey.js'
import { antsPage, bagPage, eggPage, indexAnts, indexFoes, indexZones, pageBar, questsPage, releaseAsk, travelPage } from './pages.js'

const TITLES = { shop: 'Shop', index: 'Index', gift: 'Rewards', quests: 'Quests', ants: 'My Ants', bag: 'Backpack', egg: 'Egg', travel: 'Burrows' }
// Who looks over the corner of each window.
const PEEK = { shop: 'shop', index: 'index', gift: 'gift', quests: 'quests', ants: 'ants', bag: 'bench', egg: 'egg', travel: 'burrow' }
const cookies = (n) => `<span class="price">${icon('cookie')}${short(n)}</span>`
const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(s % 60).padStart(2, '0')}`
}
const pic = (src, cls = '') => (src ? `<img class="pic ${cls}" src="${src}" alt="" draggable="false">` : `<div class="pic none ${cls}"></div>`)

// A buy button: says what is missing instead of being dead.
function buy(me, price, act) {
  const short_ = price - me.cookies
  return short_ > 0
    ? `<button class="btn poor" data-act="poor" data-need="${short_}">${cookies(price)}<small>${short(short_)} more</small></button>`
    : `<button class="btn buy" data-act="${act}">${cookies(price)}</button>`
}

// ctx = { me(), now(), send(type, msg), videos: { list() -> items to show or [], watch(id), spin() , canSpin() }, onOpen(id), onClose() , sound(name) }
export function createWindows(ctx) {
  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.hidden = true
  panel.setAttribute('role', 'dialog')
  panel.innerHTML = `<span class="peek"></span><header><h2></h2><span class="purse"></span><button class="x" type="button" aria-label="Close" data-act="close">${icon('close')}</button></header><nav></nav><div class="body"></div>`
  document.body.append(panel)
  const title = panel.querySelector('h2')
  const purse = panel.querySelector('.purse')
  const nav = panel.querySelector('nav')
  const body = panel.querySelector('.body')
  let open = null
  let tab = { shop: 'upgrades', gift: 'daily', bag: 'items', index: 'food' }
  let sel = { ants: 0, bag: 'sugar' }
  let where = null
  let ask = ''
  let auto = 0
  let endLesson = null
  const peek = panel.querySelector('.peek')
  const small = () => document.body.classList.contains('ui-low') || document.body.classList.contains('ui-portrait')
  let drawn = ''
  let spinning = null // { wedge, t0, done }
  let angle = 0

  // --- Pages --------------------------------------------------------------------------------------
  function shop(me) {
    const videos = ctx.videos.list()
    const tabs = [['upgrades', 'strength', 'Upgrades'], ...Object.keys(COSMETICS).map((s) => [s, s, COSMETICS[s].name])]
    if (videos.length) tabs.push(['videos', 'video', 'Free with video'])
    if (!tabs.some(([id]) => id === tab.shop)) tab.shop = 'upgrades'
    const head = tabs.map(([id, ic, name]) => `<button class="tab ${tab.shop === id ? 'on' : ''}" data-act="tab:${id}" aria-label="${name}" title="${name}">${icon(ic === 'body' ? 'body' : ic)}</button>`).join('')
    let html = `<h3>${tabs.find(([id]) => id === tab.shop)[2]}</h3>`
    if (tab.shop === 'upgrades') {
      const now = { strength: `${strength(me)} kg per ant`, speed: `+${Math.round((speedBonus(me) - 1) * 100)}% speed`, loads: `${1 + me.up.loads} team${me.up.loads ? 's' : ''} at once` }
      html += Object.entries(UPGRADES).map(([id, u]) => {
        const l = me.up[id]
        const max = l >= u.cost.length
        return `<div class="row">${icon(id, 'big')}<div class="grow"><b>${u.name}</b><p>${u.text}</p><div class="pips">${u.cost.map((_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}<small>${now[id]}</small></div></div>${max ? '<span class="tag">Max</span>' : buy(me, u.cost[l], `up:${id}:${l + 1}`)}</div>`
      }).join('')
    } else if (tab.shop === 'videos') {
      html += videos.map((v) => {
        const owned = v.kind === 'permanent' && ownsCosmetic(me, ...v.item)
        const have = me.video[v.id] ?? 0
        const art = v.item ? pic(cosmeticPicture(...v.item)) : icon('cookie', 'big')
        return `<div class="row">${art}<div class="grow"><b>${v.name}</b>${v.best ? ' <span class="best">BEST</span>' : ''}<p>${v.description}</p></div>${owned ? '<span class="tag">Yours</span>' : `<button class="btn video" data-act="video:${v.id}">${icon('video')}<span>${have}/${v.videos}</span></button>`}</div>`
      }).join('')
    } else {
      const slot = tab.shop
      html += `<div class="grid">${Object.entries(COSMETICS[slot].items).map(([id, item]) => {
        const own = ownsCosmetic(me, slot, id)
        const worn = me.wear[slot] === id
        const src = { daily: 'Daily reward', spin: 'Spin wheel', video: 'Videos' }[item.src]
        const foot = worn ? `<span class="tag on">${icon('check')}Worn</span>` : own ? `<button class="btn wear" data-act="wear:${slot}:${id}">Wear</button>` : item.price ? buy(me, item.price, `cos:${slot}:${id}`) : `<span class="tag">${icon('lock')}${src}</span>`
        return `<div class="tile ${worn ? 'worn' : ''}">${pic(cosmeticPicture(slot, id))}<b>${item.name}</b>${foot}</div>`
      }).join('')}</div>`
    }
    return [head, html]
  }

  function index(me) {
    const head = [['food', 'nest', 'Food'], ['ants', 'ants', 'Ants'], ['foes', 'heart', 'Attackers'], ['zones', 'burrow', 'Zones']].map(([id, ic, name]) => `<button class="tab ${tab.index === id ? 'on' : ''}" data-act="tab:${id}" aria-label="${name}" title="${name}">${icon(ic)}</button>`).join('')
    if (tab.index === 'ants') return [head, indexAnts(me)]
    if (tab.index === 'foes') return [head, indexFoes(me)]
    if (tab.index === 'zones') return [head, indexZones(me)]
    return [head, ZONES.filter((z) => me.zones.includes(z.id)).map((z) => `<h3>${z.name}</h3>${pageBar(me, `food:${z.id}`)}<div class="grid">${[...ZONE_FOODS[z.id].ids, ZONE_FOODS[z.id].trophy].map((id) => {
      const f = FOODS[id]
      const e = me.index[id]
      const r = RARITY[f.rarity]
      const foot = !e ? `<span class="tag">${f.trophy ? `Trophy, ${short(f.kg[0])} kg` : `${f.kg[0]}-${f.kg[1]} kg`}</span>` : e.c ? `<span class="tag on">${icon('check')}Found</span>` : `<button class="btn buy" data-act="index:${id}">${cookies(f.reward)}</button>`
      return `<div class="tile food ${e ? '' : 'dark'}" style="--rare:${r.color}">${pic(foodPicture(id))}<b>${e ? f.name : '???'}</b><p>${e ? `${short(e.n)} carried<br>Heaviest ${kg(e.max)} kg` : r.name}</p>${foot}</div>`
    }).join('')}</div>`).join('') + `<p class="note">${ZONES.length - me.zones.length ? `${ZONES.length - me.zones.length} more zones wait.` : 'Every zone is open.'}</p>`]
  }

  function wheel(me) {
    const n = SPIN.wedges.length
    const total = SPIN.wedges.reduce((a, w) => a + w.weight, 0)
    const colors = ['#ff5a6e', '#ffd23f', '#3d9bff', '#7be04a', '#b06bff', '#ff9a3d', '#ff7ac6', '#37c9c0']
    const what = (w) => (w.item ? COSMETICS[w.item[0]].items[w.item[1]].name : w.spins ? '+1 spin' : short(unitsToCookies(w.units, me.level)))
    const seg = SPIN.wedges.map((w, i) => {
      const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 - Math.PI / n
      const a1 = a0 + (Math.PI * 2) / n
      const mid = ((i / n) * 360).toFixed(1)
      const art = w.item ? `<image href="${cosmeticPicture(...w.item)}" x="-13" y="-90" width="26" height="26"/>` : `<g transform="translate(-10 -88) scale(.42)">${icon(w.spins ? 'spin' : 'cookie').replace(/<\/?i[^>]*>/g, '').replace('<svg ', '<svg width="48" height="48" ')}</g>`
      return `<path d="M0 0L${(Math.cos(a0) * 96).toFixed(1)} ${(Math.sin(a0) * 96).toFixed(1)}A96 96 0 0 1 ${(Math.cos(a1) * 96).toFixed(1)} ${(Math.sin(a1) * 96).toFixed(1)}Z" fill="${colors[i]}" stroke="#17131c" stroke-width="3"/><g transform="rotate(${mid})">${art}<text y="-52" text-anchor="middle">${what(w)}</text></g>`
    }).join('')
    const ready = me.spin.spins > 0
    const free = ctx.videos.canSpin()
    return `<div class="wheelbox"><div class="pin"></div><svg class="wheel" viewBox="-100 -100 200 200" style="transform:rotate(${angle}deg)">${seg}<circle r="13" fill="#fffaf0" stroke="#17131c" stroke-width="4"/></svg></div>
      <button class="btn buy wide" data-act="spin" ${ready ? '' : 'disabled'}>${ready ? `Spin (${me.spin.spins})` : `Free spin in <span data-until="${me.spin.nextAt}">${clock(me.spin.nextAt - ctx.now())}</span>`}</button>
      ${!ready && free ? `<button class="btn video wide" data-act="extra-spin">${icon('video')}<span>Extra spin</span></button>` : ''}
      <p class="note">One free spin every ${SPIN.every / 60} minutes, up to ${SPIN.cap} saved.</p>
      <h3>Chances</h3><div class="odds">${SPIN.wedges.map((w, i) => `<span><i style="background:${colors[i]}"></i>${what(w)}<b>${((w.weight / total) * 100).toFixed(w.weight / total < 0.1 ? 1 : 0)}%</b></span>`).join('')}</div>
      <p class="note">A look you already own pays Cookies instead.</p>`
  }
  function daily(me) {
    const d = me.daily
    return `<h3>Come back each day</h3><div class="days">${DAILY.map((r, i) => {
      const claimed = d.claimed.includes(i)
      const ready = i < d.day && !claimed
      const art = r.item ? pic(cosmeticPicture(...r.item)) : icon('cookie', 'big')
      return `<button class="day ${claimed ? 'claimed' : ready ? 'ready' : ''}" ${ready ? `data-act="daily:${i}"` : 'disabled'}><small>Day ${i + 1}</small>${art}<b>${short(unitsToCookies(r.units, me.level))}${r.item ? ` + ${COSMETICS[r.item[0]].items[r.item[1]].name}` : ''}</b>${claimed ? icon('check', 'mark') : ''}</button>`
    }).join('')}</div><p class="note">Miss a day? Nothing is lost, the calendar waits for you. Next day in <span data-until="${(Math.floor(ctx.now() / 86400000) + 1) * 86400000}">${clock((Math.floor(ctx.now() / 86400000) + 1) * 86400000 - ctx.now())}</span>.</p>`
  }
  function gift(me) {
    const head = [['daily', 'day', 'Daily'], ['spin', 'spin', 'Spin']].map(([id, ic, name]) => `<button class="tab named ${tab.gift === id ? 'on' : ''}" data-act="tab:${id}">${icon(ic)}${name}</button>`).join('')
    return [head, tab.gift === 'spin' ? wheel(me) : daily(me)]
  }

  function draw(force = false) {
    if (!open || spinning) return
    const me = ctx.me()
    if (!me) return
    const c = { me, now: ctx.now(), here: ctx.zone(), tab: tab[open], sel: sel[open], where }
    let [head, html] = { shop: () => shop(me), index: () => index(me), gift: () => gift(me), quests: () => questsPage(c), ants: () => antsPage(c), bag: () => bagPage(c), egg: () => eggPage(c), travel: () => travelPage(c) }[open]()
    // On phones Index and Rewards live here as tabs.
    if (small() && ['quests', 'index', 'gift'].includes(open)) head = `<div class="group">${[['quests', 'Quests'], ['index', 'Index'], ['gift', 'Rewards']].map(([id, name]) => `<button class="tab named ${open === id ? 'on' : ''}" data-act="open:${id}">${name}</button>`).join('')}</div>${head}`
    html = ask + html
    const all = open + head + html
    purse.innerHTML = cookies(me.cookies)
    if (all === drawn && !force) return
    drawn = all
    const y = body.scrollTop
    nav.innerHTML = head
    nav.hidden = !head
    body.innerHTML = html
    body.scrollTop = y
  }

  // --- Opening and closing -----------------------------------------------------------------------------
  function show(id, page) {
    if (page) tab[id] = page
    if (open === id && !page) return close()
    const was = open
    open = id
    drawn = ''
    title.textContent = TITLES[id]
    peek.innerHTML = icon(PEEK[id])
    where = null
    ask = ''
    auto = 0
    panel.dataset.id = id
    body.scrollTop = 0
    if (!was) {
      panel.hidden = false
      void panel.offsetWidth
      panel.classList.add('open')
      ctx.send('busy', { on: true })
    }
    document.body.classList.add('window-open')
    ctx.sound('open')
    draw(true)
    ctx.onOpen?.(id)
  }
  function close(quiet = false) {
    if (!open) return false
    endLesson?.()
    open = null
    auto = 0
    ctx.send('busy', { on: false })
    if (spinning) finishSpin()
    panel.classList.remove('open')
    document.body.classList.remove('window-open')
    setTimeout(() => {
      if (!open) panel.hidden = true
    }, 200)
    if (!quiet) ctx.sound('close')
    ctx.onClose?.()
    return true
  }
  window.addEventListener('pointerdown', (e) => {
    if (open && !panel.contains(e.target) && !e.target.closest?.('.side-btn, .hot')) close()
  }, { capture: true })

  // --- Actions ----------------------------------------------------------------------------------------------
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]')
    if (!b || b.disabled) return
    const [act, a, c] = b.dataset.act.split(':')
    if (act === 'close') return close()
    if (act === 'open') return show(a)
    if (act === 'say') {
      b.classList.remove('no')
      void b.offsetWidth
      b.classList.add('no')
      return ctx.say(b.dataset.act.slice(4))
    }
    if (act === 'tab') {
      tab = { ...tab, [open]: a }
      body.scrollTop = 0
      ctx.sound('click')
      return draw()
    }
    if (act === 'poor') {
      b.classList.remove('no')
      void b.offsetWidth
      b.classList.add('no')
      return ctx.poor(Number(b.dataset.need))
    }
    ctx.sound('click')
    if (act === 'up') ctx.send('buy', { upgrade: a, level: Number(c) })
    else if (act === 'cos') ctx.send('buy', { slot: a, item: c })
    else if (act === 'wear') ctx.send('wear', { slot: a, item: c })
    else if (act === 'index') ctx.send('claim', { index: a })
    else if (act === 'daily') ctx.send('claim', { daily: Number(a) })
    else if (act === 'page') ctx.send('claim', { page: b.dataset.act.slice(5) })
    else if (act === 'task') ctx.send('claim', { task: a === 'week' ? 'week' : Number(a) })
    else if (act === 'ant') {
      sel.ants = sel.ants === Number(a) ? 0 : Number(a)
      ask = ''
      draw()
      if (sel.ants) body.querySelector('.detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      ctx.taught?.()
    } else if (act === 'equip') ctx.send('equip', { u: Number(a), on: c === '1' })
    else if (act === 'best') ctx.send('best')
    else if (act === 'lock') ctx.send('lock', { u: Number(a), on: c === '1' })
    else if (act === 'release') {
      ask = releaseAsk(ctx.me(), Number(a))
      draw()
      body.scrollTop = 0
    } else if (act === 'release2') {
      ask = ''
      sel.ants = 0
      ctx.send('release', { u: Number(a) })
    } else if (act === 'unask') {
      ask = ''
      draw()
    } else if (act === 'fuse') {
      const me = ctx.me()
      const one = me.sp.find((x) => x.u === Number(a))
      // The chosen one and two more; those in the team last.
      const more = fusable(me, one).filter((x) => x.u !== one.u && !x.l).sort((x, y) => me.team.includes(x.u) - me.team.includes(y.u))
      if (more.length < 2) return ctx.say('Unlock them first')
      sel.ants = 0
      ctx.send('fuse', { ids: [one.u, more[0].u, more[1].u] })
    } else if (act === 'hatch' || act === 'auto') {
      const egg = a
      close(true)
      ctx.hatch(egg, act === 'auto' ? 1 : Number(c), act === 'auto')
    } else if (act === 'recipe') {
      sel.bag = a
      where = null
      draw()
    } else if (act === 'where') {
      where = where === a ? null : a
      draw()
    } else if (act === 'craft') ctx.send('craft', { d: a, slow: c === '1', at: ctx.me().stats.crafted })
    else if (act === 'drink') ctx.send('drink', { d: a })
    else if (act === 'slot') ctx.send('slot', { at: ctx.me().slots })
    else if (act === 'starter') {
      close(true)
      ctx.send('starter')
    } else if (act === 'way') {
      close()
      ctx.way(JSON.parse(decodeURIComponent(b.dataset.act.slice(4))))
    } else if (act === 'wayzone') {
      close()
      ctx.wayZone(a)
    } else if (act === 'goto') ctx.travel(a)
    else if (act === 'spin' && !spinning) {
      b.disabled = true
      ctx.send('spin')
    } else if (act === 'video') ctx.videos.watch(a)
    else if (act === 'extra-spin') ctx.videos.spin()
  })
  // A panel keeps the wheel and touches to itself.
  panel.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true })

  function finishSpin() {
    const s = spinning
    spinning = null
    s?.done()
    draw(true)
  }
  // The server chose the wedge; the wheel only shows it. done() runs when it stops.
  function spinTo(wedge, done) {
    const w = body.querySelector('.wheel')
    if (!open || tab.gift !== 'spin' || !w) return done()
    const n = SPIN.wedges.length
    const base = angle - (angle % 360)
    angle = base + 360 * 5 - (wedge / n) * 360 + (Math.random() - 0.5) * (220 / n)
    spinning = { done }
    w.style.transition = 'transform 3.1s cubic-bezier(0.12, 0.75, 0.12, 1)'
    w.style.transform = `rotate(${angle}deg)`
    // Ticks slow down with the wheel.
    let k = 0
    const tick = () => {
      if (!spinning || k > 26) return
      ctx.sound('tick')
      k++
      setTimeout(tick, 40 + k * k * 0.42)
    }
    tick()
    setTimeout(() => spinning && finishSpin(), 3250)
  }

  setInterval(() => {
    if (!open || spinning) return
    for (const e of panel.querySelectorAll('[data-until]')) e.textContent = clock(Number(e.dataset.until) - ctx.now())
  }, 1000)

  return {
    show,
    close,
    draw,
    spinTo,
    // The first special ant: everything dark but its card (closed by any tap).
    teach() {
      if (open) return
      show('ants')
      const veil = document.createElement('div')
      veil.className = 'teach'
      veil.innerHTML = '<p>Tap your new ant, then <b>Equip</b>. It takes the place of plain ants and lifts more.</p><button type="button">Skip</button>'
      document.body.append(veil)
      document.body.classList.add('teaching')
      const end = () => {
        endLesson = null
        veil.remove()
        document.body.classList.remove('teaching')
      }
      endLesson = end
      veil.querySelector('button').addEventListener('click', end)
      setTimeout(() => window.addEventListener('pointerdown', end, { once: true }), 300)
    },
    get open() {
      return open
    },
    get spinning() {
      return !!spinning
    },
    videoItems: VIDEO_ITEMS,
  }
}
