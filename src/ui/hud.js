// The always-visible interface: quest and nest level, Cookies and lifting power, the three window buttons,
// messages. Laid out around the areas Bloxity draws in (toolbar, chat); the middle of the screen stays free.
import './hud.css'
import { FOODS } from '../game/data.js'
import { power, questProgress, strength, xpNeed } from '../game/rules.js'
import { icon, kg, short } from './icons.js'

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
      const name = FOODS[q.food].name.toLowerCase()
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
  for (const [id, name] of [['shop', 'Shop'], ['index', 'Index'], ['gift', 'Rewards']]) {
    const b = el('button', 'side-btn', `${icon(id)}<span>${name}</span><em hidden></em>`)
    b.type = 'button'
    b.addEventListener('click', () => onOpen(id))
    buttons[id] = b
    side.append(b)
  }
  const toast = el('div', 'toast')
  const banner = el('div', 'banner')
  const fps = el('div', 'fps')
  fps.hidden = true
  const timer = el('div', 'boost', '')
  timer.hidden = true
  const status = el('div', 'status')
  status.hidden = true
  root.append(top, stats, side, toast, banner, fps, timer, status)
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
    // me = the save, freeAnts = ants with nothing to do
    set(me, freeAnts) {
      last = { me, freeAnts }
      real = me.cookies
      const p = questProgress(me)
      const t = questText(p)
      set(q.text, t.text)
      set(q.ico, icon(t.icon))
      set(q.n, `${short(p.have)}/${short(p.n)}`)
      q.bar.style.width = `${(p.have / p.n) * 100}%`
      const need = xpNeed(me.level)
      // In portrait the Cookies sit right under the quest card, however many lines it has.
      root.style.setProperty('--quest-h', `${quest.offsetHeight + 4}px`)
      set(n.lv, `Lv ${me.level}`)
      n.bar.style.width = Number.isFinite(need) ? `${(me.xp / need) * 100}%` : '100%'
      const s = strength(me)
      set(weight, `<b>${kg(freeAnts * s)}</b><small> / ${kg(power(me))}<u> kg</u></small>`)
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
      if (bannerLeft > 0 && (bannerLeft -= dt) <= 0) banner.classList.remove('show')
      const boost = last ? last.me.boost - now : 0
      timer.hidden = boost <= 0
      if (boost > 0) set(timer, `${icon('cookie')}<b>2x</b> ${Math.floor(boost / 60000)}:${String(Math.floor(boost / 1000) % 60).padStart(2, '0')}`)
    },
  }
}
