// The always-visible interface: quest and nest level, Cookies and lifting power, the three window buttons,
// messages. Laid out around the areas Bloxity draws in (toolbar, chat); the middle of the screen stays free.
import './hud.css'
import { AREAS, DRINKS, FOES, FOODS, LINK } from '../game/data.js'
import { harvestEnds, harvestZone, power, questProgress, xpNeed } from '../game/rules.js'
import { drinkIcon, icon, kg, raw, short } from './icons.js'

const el = (tag, cls, html = '') => {
  const e = document.createElement(tag)
  e.className = cls
  e.innerHTML = html
  return e
}
const set = (e, html) => {
  if (e.last !== html) {
    e.last = html
    e.innerHTML = html
  }
}

export function questText(q) {
  const many = q.n > 1
  switch (q.type) {
    case 'deliver': {
      const name = FOODS[q.food].name.toLowerCase().replace(/^the /, '')
      return { text: many ? `Bring home ${q.n} ${name}${name.endsWith('s') ? '' : name === 'leaf' ? '' : 's'}`.replace('berrys', 'berries').replace('leafs', 'leaves') : `Bring home a${/^[aeiou]/.test(name) ? 'n' : ''} ${name}`, icon: 'nest' }
    }
    case 'ants': return { text: `Hatch ${q.n} ants`, icon: 'ant' }
    case 'level': return { text: `Nest level ${q.n}`, icon: 'nest' }
    case 'buy': return { text: 'Buy an upgrade', icon: 'shop' }
    case 'foods': return { text: `Discover ${q.n} foods`, icon: 'index' }
    case 'treat': return { text: 'Join a Team Lift', icon: 'treat' }
    case 'golden': return { text: 'Find golden food', icon: 'star' }
    case 'kg': return { text: `Carry ${short(q.n)} kg home`, icon: 'weight' }
    case 'cookies': return { text: `Earn ${short(q.n)} Cookies`, icon: 'cookie' }
    case 'gate': return { text: { fence: 'Open the fence!', ramp: 'Push the rock away!', reddoor: 'Ring at the Red Door!' }[q.link] ?? `Open ${AREAS[LINK[q.link].b.zone].name}`, icon: 'go' }
    case 'egg': return { text: many ? `Hatch ${q.n} eggs` : 'Hatch an egg!', icon: 'egg' }
    case 'team': return { text: 'Put it in your team', icon: 'ants' }
    case 'drink': return { text: 'Make and drink a drink', icon: 'bench' }
    case 'craft': return { text: 'Make a drink', icon: 'bench' }
    case 'foe': return { text: q.foe ? `Beat the ${FOES[q.foe].name}` : `Beat ${many ? `${q.n} attackers` : 'an attacker'}`, icon: 'heart' }
    case 'burrows': return { text: `Find ${q.n} Burrows`, icon: 'burrow' }
    case 'pick': return { text: `Pick up ${q.n} ingredient${many ? 's' : ''}`, icon: 'bag' }
    case 'pieces': return { text: `Bring home ${q.n} pieces of food`, icon: 'nest' }
    case 'daily': return { text: `Finish ${q.n} daily quests`, icon: 'quests' }
    default: return { text: 'Explore', icon: 'star' }
  }
}

export function createHud({ onOpen }) {
  const root = el('div', 'hud')
  const quest = el('div', 'quest card', `<div class="q-line"><span class="q-text"></span><span class="q-ico"></span><span class="q-n"></span></div><div class="bar"><b></b></div>`)
  const nest = el('div', 'nestbar', `${icon('nest')}<span class="n-lv"></span><div class="bar thin"><b></b></div>`)
  const top = el('div', 'top')
  top.append(quest, nest)
  const stats = el('div', 'stats', `<div class="stat cookies">${icon('cookie')}<span></span></div><div class="stat weight">${icon('weight')}<span></span></div>`)
  const side = el('div', 'side')
  const buttons = {}
  for (const [id, name] of [['shop', 'Shop'], ['quests', 'Quests'], ['index', 'Index'], ['gift', 'Rewards']]) {
    const b = el('button', 'side-btn', `${icon(id)}<span>${name}</span><em hidden></em>`)
    b.type = 'button'
    b.addEventListener('click', () => onOpen(id))
    buttons[id] = b
    side.append(b)
  }
  // The hotbar: backpack and My Ants, each from the moment there is something in it.
  const hotbar = el('div', 'hotbar')
  for (const [id, name, key] of [['bag', 'Backpack', 'B'], ['ants', 'My Ants', 'T']]) {
    const b = el('button', 'hot', `<u>${key}</u>${icon(id)}<em hidden>NEW!</em>`)
    b.type = 'button'
    b.hidden = true
    b.setAttribute('aria-label', name)
    b.addEventListener('click', () => {
      b.querySelector('em').hidden = true
      onOpen(id)
    })
    buttons[id] = b
    hotbar.append(b)
  }
  const hearts = el('div', 'hearts')
  const boss = el('div', 'boss', '<b></b><div class="bar"><i></i></div>')
  const drinks = el('div', 'drinks')
  const card = el('div', 'gocard')
  const frost = el('div', 'veil-frost')
  const dark = el('div', 'veil-dark')
  const hurt = el('div', 'veil-hurt')
  const other = el('div', 'other')
  const toast = el('div', 'toast')
  const banner = el('div', 'banner')
  const fps = el('div', 'fps')
  fps.hidden = true
  const timer = el('div', 'boost', '')
  timer.hidden = true
  const status = el('div', 'status')
  status.hidden = true
  top.append(boss)
  root.append(dark, frost, hurt, top, stats, side, hearts, hotbar, drinks, card, other, toast, banner, fps, timer, status)
  document.body.append(root)

  const q = { text: quest.querySelector('.q-text'), ico: quest.querySelector('.q-ico'), n: quest.querySelector('.q-n'), bar: quest.querySelector('.bar b') }
  const n = { lv: nest.querySelector('.n-lv'), bar: nest.querySelector('.bar b') }
  const cookies = stats.querySelector('.cookies span')
  const weight = stats.querySelector('.weight span')

  // --- Cookies count up instead of jumping -----------------------------------------------------
  let shown = 0
  let real = 0
  let hold = 0 // Cookies still flying to the counter
  let bump = 0

  // --- Messages: one at a time, 2 s ---------------------------------------------------------------
  const queue = []
  let left = 0
  function say(html, tone = '') {
    // The newest matters most; a repeated message only restarts.
    if (toast.last === html && left > 0) {
      left = 2
      return
    }
    queue.length = Math.min(queue.length, 1)
    queue.push({ html, tone })
  }
  let bannerLeft = 0
  function big(title, sub = '', cls = '') {
    banner.className = `banner ${cls}`
    banner.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`
    void banner.offsetWidth
    banner.classList.add('show')
    bannerLeft = 2.4
  }

  // --- Layout round Bloxity's own controls -----------------------------------------------------------
  let areas = []
  function layout() {
    const w = window.innerWidth
    const h = window.innerHeight
    const portrait = h > w && w < 640
    const low = h <= 500 // landscape phones
    document.body.classList.toggle('ui-portrait', portrait)
    document.body.classList.toggle('ui-low', low && !portrait)
    document.body.classList.toggle('ui-wide', !portrait && !low)
    const bar = areas.find((a) => a.id === 'toolbar') ?? { left: 0, top: 0, width: 0, height: 0 }
    const chat = areas.find((a) => a.id === 'chat') ?? { left: 0, top: 0, width: 0, height: 0 }
    const barRight = bar.left + bar.width
    const barBottom = bar.top + bar.height
    const chatRight = chat.left + chat.width
    const chatBottom = chat.top + chat.height
    const s = root.style
    if (portrait) {
      // Everything goes in the strip right of the chat feed, under the toolbar.
      s.setProperty('--top', `${barBottom + 4}px`)
      s.setProperty('--strip', `${Math.max(84, w - chatRight - 12)}px`)
    } else {
      s.setProperty('--top', '10px')
      const width = low ? 230 : 330
      const x = Math.max((w - width) / 2, barRight + 10, chatRight + 10)
      s.setProperty('--quest-w', `${width}px`)
      s.setProperty('--quest-x', `${x}px`)
      s.setProperty('--stats-y', `${Math.max(h * 0.47, chatBottom + 12)}px`)
    }
  }
  window.addEventListener('resize', layout)

  let last = null
  let zoneName = ''
  let harvest = null
  let cardLeft = 0
  let drinksAt = 0
  function drawHearts(n, max) {
    const html = `${icon('heart')}<div>${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`
    if (hearts.last === html) return
    if (hearts.last && n < (hearts.n ?? n)) {
      hearts.classList.remove('crack')
      void hearts.offsetWidth
      hearts.classList.add('crack')
    }
    hearts.n = n
    set(hearts, html)
  }
  return {
    root,
    buttons,
    say,
    big,
    setAreas(a) {
      areas = a
      layout()
    },
    counter: () => stats.querySelector('.cookies .ico').getBoundingClientRect(),
    // Cookies on their way to the counter are not counted yet.
    holdCookies(amount) {
      hold += amount
    },
    landCookies(amount) {
      hold = Math.max(0, hold - amount)
      bump = 1
      stats.firstChild.classList.remove('pop')
      void stats.offsetWidth
      stats.firstChild.classList.add('pop')
    },
    badge(id, on) {
      buttons[id].querySelector('em').hidden = !on
    },
    status(text) {
      status.hidden = !text
      status.textContent = text
    },
    setFps(v) {
      fps.hidden = v === null
      if (v !== null) fps.textContent = `${Math.round(v)} FPS`
    },
    // Something new lies in the backpack or among the ants.
    newItem(id) {
      const b = buttons[id]
      if (document.body.classList.contains('window-open')) return
      b.querySelector('em').hidden = false
    },
    zone(name, n) {
      root.dataset.zone = n
      zoneName = name
    },
    // The big moments of a fight.
    hearts(n, max, hit = false) {
      drawHearts(n, max)
      if (!hit) return
      hurt.classList.remove('go')
      void hurt.offsetWidth
      hurt.classList.add('go')
    },
    danger(on, n, max) {
      if (on !== hearts.classList.contains('show')) hearts.classList.toggle('show', on)
      if (on) drawHearts(n, max)
    },
    boss(b) {
      const on = !!b
      if (on) set(boss.firstChild, b.name)
      if (on !== top.classList.contains('fight')) {
        top.classList.toggle('fight', on)
        root.style.setProperty('--quest-h', `${top.offsetHeight + 8}px`)
      }
      if (!on) return
      boss.querySelector('i').style.width = `${Math.max(0, b.hp) * 100}%`
    },
    cold(k) {
      const o = k > 0.35 ? ((k - 0.35) / 0.65).toFixed(2) : '0'
      if (frost.o !== o) frost.style.opacity = frost.o = o
    },
    dark(on) {
      dark.classList.toggle('on', on)
    },
    // The small button's text on desktop: "F  Hatch".
    second(text) {
      const html = text ? `<u>F</u>${text}` : ''
      if (other.last !== html) set(other, html)
      other.classList.toggle('show', !!text)
    },
    // A card at the bottom: { icon, title, text, part, go, stay }.
    card(c, onGo) {
      card.innerHTML = `${icon(c.icon, 'big')}<div class="grow"><b>${c.title}</b>${c.part === undefined ? `<p>${c.text}</p>` : `<div class="bar"><b style="width:${Math.min(100, c.part * 100)}%"></b><span>${c.text}</span></div>`}</div><button type="button" class="btn buy go">${c.go}</button>${c.stay ? '' : `<button type="button" class="x" aria-label="Close">${icon('close')}</button>`}`
      card.querySelector('.go').addEventListener('click', onGo)
      card.querySelector('.x')?.addEventListener('click', () => card.classList.remove('show'))
      card.classList.add('show')
      cardLeft = c.stay ? Infinity : 6
    },
    closeCard() {
      card.classList.remove('show')
    },
    // me = the save, free = kg that has nothing to do
    set(me, free, now) {
      last = { me, free, at: performance.now() }
      buttons.quests.hidden = me.zones.length < 2 && me.quest.i < 3
      buttons.bag.hidden = !(me.zones.length > 1 || Object.values(me.items).some((n) => n > 0) || Object.values(me.drinks).some((n) => n > 0))
      buttons.ants.hidden = !me.stats.eggs
      harvest = harvestZone(me, now ?? Date.now())
      real = me.cookies
      const p = questProgress(me)
      const t = questText(p)
      set(q.text, t.text)
      set(q.ico, icon(t.icon))
      set(q.n, `${short(p.have)}/${short(p.n)}`)
      q.bar.style.width = `${(p.have / p.n) * 100}%`
      const need = xpNeed(me.level)
      // In portrait the Cookies sit right under the quest card, however many lines it has.
      root.style.setProperty('--quest-h', `${top.offsetHeight + 8}px`)
      set(n.lv, `Lv ${me.level}`)
      n.bar.style.width = Number.isFinite(need) ? `${(me.xp / need) * 100}%` : '100%'
      set(weight, `<b>${kg(free)}</b><small> / ${kg(power(me))}<u> kg</u></small>`)
    },
    questDone() {
      quest.classList.remove('done')
      void quest.offsetWidth
      quest.classList.add('done')
    },
    update(dt, now) {
      const goal = Math.max(0, real - hold)
      if (shown !== goal) {
        const d = goal - shown
        shown = Math.abs(d) < 1 ? goal : shown + d * (1 - Math.exp(-10 * dt)) + Math.sign(d) * Math.min(Math.abs(d), 0.5)
        if ((d > 0 && shown > goal) || (d < 0 && shown < goal)) shown = goal
        set(cookies, short(Math.round(shown)))
      } else if (!cookies.last) set(cookies, short(shown))
      if (left > 0) {
        left -= dt
        if (left <= 0) toast.classList.remove('show')
      } else if (queue.length) {
        const m = queue.shift()
        toast.className = `toast ${m.tone}`
        set(toast, m.html)
        void toast.offsetWidth
        toast.classList.add('show')
        left = 2
      }
      if (cardLeft > 0 && Number.isFinite(cardLeft) && (cardLeft -= dt) <= 0) card.classList.remove('show')
      drinksAt -= dt
      if (last && drinksAt <= 0) {
        drinksAt = 1
        const gone = performance.now() - last.at
        const left = Object.entries(last.me.fx).map(([d, ms]) => [d, ms - gone]).filter(([, ms]) => ms > 0)
        const mm = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
        const until = harvestEnds(now) - now
        set(drinks, `${left.map(([d, ms]) => `<span>${raw(drinkIcon(d, DRINKS[d].color))}${mm(ms)}</span>`).join('')}${harvest && AREAS[harvest].name === zoneName ? `<span class="harvest">${icon('sun')}2x ${Math.floor(until / 3600000)}h ${String(Math.floor(until / 60000) % 60).padStart(2, '0')}m</span>` : ''}`)
      }
      if (bannerLeft > 0 && (bannerLeft -= dt) <= 0) banner.classList.remove('show')
      const boost = last ? last.me.boost - now : 0
      timer.hidden = boost <= 0
      if (boost > 0) set(timer, `${icon('cookie')}<b>2x</b> ${Math.floor(boost / 60000)}:${String(Math.floor(boost / 1000) % 60).padStart(2, '0')}`)
    },
  }
}
