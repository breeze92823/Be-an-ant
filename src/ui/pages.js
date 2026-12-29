// The journey's windows as HTML: My Ants, Backpack with the workbench, Quests, the Burrow map. Each page gets
// c = { me, now, tab, kg(), here, sel } and returns [head, body]; windows.js draws them and runs their buttons.
import { ANTS, AREAS, BREW, DRINKS, DRINK_IDS, EGGS, FIGHT, FOES, FOODS, ITEMS, ITEM_IDS, PITY, STAR, STARTER, TALENTS, TASKS, TIERS, TIER_IDS, ZONES, COSMETICS } from '../game/data.js'
import * as J from '../game/journey.js'
import * as R from '../game/rules.js'
import { drinkIcon, icon, itemIcon, kg, raw, short } from './icons.js'
import { antPictureOf, cosmeticPicture, foePictureOf } from './thumb.js'
import { questText } from './hud.js'

const pic = (src, cls = '') => `<img class="pic ${cls}" src="${src}" alt="" draggable="false">`
const cookies = (n) => `<span class="price">${icon('cookie')}${short(n)}</span>`
const stars = (n) => (n ? `<span class="stars">${'★'.repeat(n)}</span>` : '')
const x2 = (n) => (Math.round(n * 100) / 100).toString()
export const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(s % 60).padStart(2, '0')}`
}

// --- My Ants ---------------------------------------------------------------------------------------------------
function antCard(a, { sel, worn }) {
  const k = ANTS[a.k]
  return `<button class="ant ${sel ? 'sel' : ''} ${worn ? 'worn' : ''}" style="--rare:${TIERS[k.tier].color}" data-act="ant:${a.u}">${a.l ? icon('lock', 'lk') : ''}${stars(a.s)}${pic(antPictureOf(a.k))}<span>${icon('ant')}${k.takes}${icon('weight')}x${x2(R.antLift(a))}</span></button>`
}
export function antsPage({ me, sel }) {
  const used = R.antsUsed(me)
  const team = J.teamOf(me).sort((a, b) => R.antLift(b) - R.antLift(a))
  const rest = me.sp.filter((a) => !me.team.includes(a.u)).sort((a, b) => R.antLift(b) - R.antLift(a))
  const a = me.sp.find((x) => x.u === sel)
  let detail = ''
  if (a) {
    const k = ANTS[a.k]
    const worn = me.team.includes(a.u)
    const same = J.fusable(me, a)
    const free = R.plainAnts(me)
    const fits = worn || free >= k.takes
    detail = `<div class="detail" style="--rare:${TIERS[k.tier].color}">${pic(antPictureOf(a.k), 'big')}<div class="grow"><b>${k.name} ${stars(a.s)}</b><em>${TIERS[k.tier].name}</em><p>${icon('ant')} takes ${k.takes} ants ${icon('weight')} lifts like ${x2(R.antLift(a))}</p>${k.talent ? `<p class="talent">${TALENTS[k.talent].name}: ${TALENTS[k.talent].text}</p>` : ''}<p>From the ${EGGS[k.egg].name}</p></div>
      <div class="acts">${fits ? `<button class="btn ${worn ? 'wear' : 'buy'}" data-act="equip:${a.u}:${worn ? 0 : 1}">${worn ? 'Take off' : 'Equip'}</button>` : `<button class="btn poor" data-act="say:Needs ${k.takes} ants, you have ${free}">Needs ${k.takes} ants,<small>you have ${free}</small></button>`}
      <button class="btn small" data-act="lock:${a.u}:${a.l ? 0 : 1}">${icon('lock')}<small>${a.l ? 'Unlock' : 'Lock'}</small></button>
      ${a.s < STAR.max ? `<button class="btn small ${same.length >= STAR.need ? 'video' : 'poor'}" data-act="${same.length >= STAR.need ? `fuse:${a.u}` : `say:Fusing needs ${STAR.need} of the same kind and star`}">${icon('star')}<small>Fuse ${Math.min(same.length, STAR.need)}/${STAR.need}</small></button>` : ''}
      ${worn || a.l ? '' : `<button class="btn small red" data-act="release:${a.u}">${icon('close')}<small>Release</small></button>`}</div></div>`
  }
  return ['', `<div class="antbar"><span class="used"><i style="width:${me.ants ? (used / me.ants) * 100 : 0}%"></i><b>${icon('ant')}${used}/${me.ants}</b></span><button class="btn buy" data-act="best">Equip Best</button></div>
    <div class="team">${team.length ? team.map((x) => antCard(x, { sel: x.u === sel, worn: true })).join('') : '<p>Your team is empty. Tap an ant below.</p>'}</div>
    ${detail}
    <div class="plain">${icon('ant')}<b>${R.plainAnts(me)}x</b> plain ants ${icon('weight')} <b>${kg(R.power(me))} kg</b> together</div>
    <h3>All other ants <small>${me.sp.length}/150</small></h3><div class="antgrid">${rest.map((x) => antCard(x, { sel: x.u === sel })).join('') || '<p>Eggs stand in many zones. The first is in the Garden Beds.</p>'}</div>`]
}
export function releaseAsk(me, u) {
  const a = me.sp.find((x) => x.u === u)
  return a ? `<div class="ask"><b>Release ${ANTS[a.k].name}${a.s ? ` ${'★'.repeat(a.s)}` : ''}?</b><p>It leaves for good and gives ${cookies(J.releasePay(a))}</p><div><button class="btn red" data-act="release2:${u}">Release</button><button class="btn" data-act="unask">Keep it</button></div></div>` : ''
}

// --- Eggs: odds and promises ---------------------------------------------------------------------------------------
export function eggPage({ me, here }) {
  const e = Object.values(EGGS).find((x) => x.zone === here)
  if (!e) return ['', '<p class="note">There is no egg in this zone.</p>']
  const odds = J.eggOdds(me)
  const [a, b] = me.pity[e.id] ?? [0, 0]
  const first = e.id === 'garden' && !me.stats.eggs
  const poor = (n) => me.cookies < e.price * n
  const buy = (n, label) => (poor(n) ? `<button class="btn poor" data-act="poor" data-need="${e.price * n - me.cookies}">${label} ${cookies(e.price * n)}</button>` : `<button class="btn buy" data-act="hatch:${e.id}:${n}">${label} ${cookies(e.price * n)}</button>`)
  return ['', `<h3>${e.name}</h3><div class="eggrow">${buy(1, 'Hatch')}${me.pity[e.id] ? buy(3, 'x3') + `<button class="btn ${poor(1) ? 'poor' : 'wear'}" data-act="auto:${e.id}">Automatic</button>` : ''}</div>
    ${first ? '<p class="note">Your very first egg always holds the Honeypot Ant.</p>' : ''}
    <div class="oddlist">${e.kinds.map((k, i) => `<div style="--rare:${TIERS[TIER_IDS[i]].color}">${pic(antPictureOf(k), me.seen_ants.includes(k) ? '' : 'dark')}<b>${me.seen_ants.includes(k) ? ANTS[k].name : '???'}</b><span>${TIERS[TIER_IDS[i]].name}</span><em>${odds[TIER_IDS[i]].toFixed(1).replace(/\.0$/, '')}%</em></div>`).join('')}</div>
    <p class="note">Epic or better for sure within ${PITY.epic - a} more, Legendary or better within ${PITY.legendary - b} more.</p>`]
}

// --- Backpack and workbench --------------------------------------------------------------------------------------------
const need = (me, d) => Object.entries(DRINKS[d].needs).map(([i, n]) => `<button class="need ${(me.items[i] ?? 0) >= n ? 'ok' : ''}" data-act="where:${i}" title="${ITEMS[i].name}">${raw(itemIcon(i, ITEMS[i].color))}<b>${me.items[i] ?? 0}/${n}</b></button>`).join('')
export function bagPage({ me, now, tab, here, sel, where }) {
  const head = [['items', 'bag', 'Backpack'], ['brew', 'bench', 'Workbench']].map(([id, ic, n]) => `<button class="tab named ${tab === id ? 'on' : ''}" data-act="tab:${id}">${icon(ic)}${n}</button>`).join('')
  const spot = where ? `<div class="where">${raw(itemIcon(where, ITEMS[where].color))}<p><b>${ITEMS[where].name}</b> sparkles in ${ITEMS[where].zones.map((z) => (me.zones.includes(z) ? AREAS[z].name : '???')).join(', ')}. Attackers, secrets and golden food there drop it too.</p></div>` : ''
  const mine = DRINK_IDS.filter((d) => me.drinks[d] > 0 || me.fx[d] > 0)
  const bottles = `<h3>Drinks</h3><div class="grid">${mine.map((d) => `<div class="tile">${raw(drinkIcon(d, DRINKS[d].color), 'pic')}<b>${DRINKS[d].name}</b><p>${DRINKS[d].text}</p>${me.drinks[d] > 0 ? `<button class="btn buy" data-act="drink:${d}">Drink (${me.drinks[d]})</button>` : '<span class="tag on">Working</span>'}</div>`).join('') || '<p>No drinks yet. Make some at a workbench.</p>'}</div>`
  if (tab !== 'brew') {
    const list = ITEM_IDS.filter((i) => me.items[i] > 0)
    const chest = !me.starter && me.zones.includes('beds') ? `<div class="row chestrow">${icon('chest', 'big')}<div class="grow"><b>Starter Chest</b><p>One Garden Egg hatch and ingredients for four drinks. Once only, it waits for you.</p></div>${me.cookies >= STARTER.price ? `<button class="btn buy" data-act="starter">${cookies(STARTER.price)}</button>` : `<button class="btn poor" data-act="poor" data-need="${STARTER.price - me.cookies}">${cookies(STARTER.price)}</button>`}</div>` : ''
    return [head, `${chest}${bottles}<h3>Ingredients</h3>${spot}<div class="items">${list.map((i) => `<button data-act="where:${i}">${raw(itemIcon(i, ITEMS[i].color))}<b>${me.items[i]}</b><small>${ITEMS[i].name}</small></button>`).join('') || '<p>Walk over the sparkling spots in the zones beyond the fence.</p>'}</div>`]
  }
  const bench = AREAS[here].bench
  const known = DRINK_IDS.filter((d) => J.knowsDrink(me, d))
  const d = known.includes(sel) ? sel : known[0]
  if (!d) return [head, '<p class="note">The first workbench stands in the Garden Beds.</p>']
  const can = J.canCraft(me, d) && me.brews.length < me.slots
  const make = (slow) => {
    const label = slow ? `Slow brew: ${BREW.drinks} drinks<small>${DRINKS[d].brew} h, also while you are away</small>` : `CRAFT <small>${DRINKS[d].s} s</small>`
    if (!bench) return slow ? '<p class="note">Go to a workbench to make it.</p>' : ''
    return `<button class="btn wide ${can ? (slow ? 'wear' : 'buy') : 'poor'}" data-act="${can ? `craft:${d}:${slow ? 1 : 0}` : `say:${me.brews.length >= me.slots ? 'The pot is busy' : 'Some ingredients are missing'}`}">${label}</button>`
  }
  const slot = me.slots <= BREW.slotPrice.length ? (me.cookies >= BREW.slotPrice[me.slots - 1] ? `<button class="pot add" data-act="slot">+${cookies(BREW.slotPrice[me.slots - 1])}</button>` : `<button class="pot add" data-act="poor" data-need="${BREW.slotPrice[me.slots - 1] - me.cookies}">+${cookies(BREW.slotPrice[me.slots - 1])}</button>`) : ''
  return [head, `<div class="recipes">${known.map((k) => `<button class="recipe ${k === d ? 'on' : ''}" data-act="recipe:${k}" aria-label="${DRINKS[k].name}">${raw(drinkIcon(k, DRINKS[k].color))}${J.canCraft(me, k) ? '<em></em>' : ''}</button>`).join('')}</div>
    <div class="brew">${raw(drinkIcon(d, DRINKS[d].color), 'big')}<div class="grow"><b>${DRINKS[d].name}</b><p>${DRINKS[d].text}, ${DRINKS[d].min} min</p></div><div class="needs">${need(me, d)}</div></div>${spot}${make(false)}${make(true)}
    <div class="pots">${Array.from({ length: me.slots }, (_, i) => {
      const b = me.brews[i]
      return b ? `<div class="pot busy">${raw(drinkIcon(b.d, DRINKS[b.d].color))}<b data-until="${b.end}">${clock(b.end - now)}</b></div>` : '<div class="pot"></div>'
    }).join('')}${slot}</div>${bottles}`]
}

// --- Quests ----------------------------------------------------------------------------------------------------------------
const line = (q, pay, act, extra = '') => {
  const t = questText(q)
  const done = q.have >= q.n
  return `<div class="row quest-row ${q.got ? 'got' : ''}">${icon(t.icon, 'big')}<div class="grow"><b>${t.text}</b><div class="bar"><b style="width:${Math.min(100, (q.have / q.n) * 100)}%"></b><span>${short(q.have)}/${short(q.n)}</span></div>${extra}</div><div class="acts2">${pay}${q.got ? icon('check') : done && act ? `<button class="btn buy" data-act="${act}">Take</button>` : act !== null && !done ? `<button class="btn wear show" data-act="way:${encodeURIComponent(JSON.stringify({ type: q.type, food: q.food, link: q.link, foe: q.foe, n: q.n }))}">Show me</button>` : ''}</div></div>`
}
export function questsPage({ me, now }) {
  const q = R.questProgress(me)
  const side = R.sideProgress(me)
  const t = me.tasks
  const [slot, id] = J.weekPrize(t.week)
  const h = R.harvestZone(me, now)
  const day = (Math.floor(now / 86400000) + 1) * 86400000
  const week = (J.utcWeek(now) + 1) * 7 * 86400000 - 3 * 86400000
  const guard = h && AREAS[h]
  return ['', `<h3>Journey</h3>${line(q, cookies(R.questPay(q, me.level)), '')}<h3>Side quest</h3>${line(side, cookies(side.pay), '')}
    ${guard ? `<div class="row harvest-row">${icon('sun', 'big')}<div class="grow"><b>Fresh Harvest: ${guard.name}</b><p>Food from there pays double for <span data-until="${R.harvestEnds(now)}">${clock(R.harvestEnds(now) - now)}</span></p></div><button class="btn wear show" data-act="wayzone:${h}">Show me</button></div>` : ''}
    <h3>Today <small>new in <span data-until="${day}">${clock(day - now)}</span></small></h3>${t.list.map((x, i) => line(x, cookies(R.unitsToCookies(TASKS.units, me.level)), `task:${i}`)).join('')}
    <h3>This week <small>new in <span data-until="${week}">${clock(week - now)}</span></small></h3><div class="week"><div class="prize">${pic(cosmeticPicture(slot, id))}<b>${COSMETICS[slot].items[id].name}</b><small>It comes back, nobody misses it</small></div><div class="grow">${t.line.map((x) => line(x, '', x.type === 'daily' ? null : '')).join('')}<button class="btn wide ${t.got ? '' : t.line.every((x) => x.have >= x.n) ? 'buy' : 'poor'}" ${t.got ? 'disabled' : ''} data-act="${t.line.every((x) => x.have >= x.n) ? 'task:week' : 'say:Finish all of the week first'}">${t.got ? 'Yours!' : 'Take the prize'}</button></div></div>`]
}

// --- The Burrow map -----------------------------------------------------------------------------------------------------------
export function travelPage({ me, here, now }) {
  const h = R.harvestZone(me, now)
  return ['', `<p class="note">Food in your hands stays here: deliver it first.</p><div class="zones">${ZONES.map((z) => {
    const seen = me.zones.includes(z.id)
    const can = z.id === 'garden' || me.burrows.includes(z.id)
    const at = z.id === here
    return `<button class="zone ${at ? 'at' : can ? '' : 'shut'}" ${can && !at ? `data-act="goto:${z.id}"` : `data-act="say:${at ? 'You are here' : 'Find its Burrow first'}"`}><i>${z.n}</i><b>${seen ? z.name : '???'}</b>${z.id === h ? '<em>2x</em>' : ''}${z.guard && seen ? `<span class="${me.foes[z.guard.kind] ? 'won' : ''}">${me.foes[z.guard.kind] ? icon('key') : icon('lock')}</span>` : ''}</button>`
  }).join('')}</div><p class="note">${icon('gear')} ${J.gearsOf(me)}/3 Brass Gears ${icon('fuse')} ${J.fusesOf(me)}/3 Fuses</p>`]
}

// --- Index: collections ------------------------------------------------------------------------------------------------------------
export function pageBar(me, id) {
  const p = J.pagesOf(me).find((x) => x.id === id)
  const got = me.pages.includes(id)
  return `<div class="pagebar"><b>${p.have}/${p.need}</b>${p.bonus ? `<small>${p.bonus} for good</small>` : ''}${got ? `<span class="tag on">${icon('check')}Complete</span>` : p.have >= p.need ? `<button class="btn buy" data-act="page:${id}">Take ${cookies(R.unitsToCookies(p.units, me.level))}</button>` : `<span class="tag">${cookies(R.unitsToCookies(p.units, me.level))} when full</span>`}</div>`
}
export const indexAnts = (me) => Object.values(EGGS).map((e) => `<h3>${me.zones.includes(e.zone) ? e.name : 'An egg somewhere'}</h3>${pageBar(me, `ants:${e.id}`)}<div class="grid small">${e.kinds.map((k) => {
  const seen = me.seen_ants.includes(k)
  return `<div class="tile food ${seen ? '' : 'dark'}" style="--rare:${TIERS[ANTS[k].tier].color}">${seen || me.zones.includes(e.zone) ? pic(antPictureOf(k)) : '<div class="pic none"></div>'}<b>${seen ? ANTS[k].name : '???'}</b><p>${TIERS[ANTS[k].tier].name}</p></div>`
}).join('')}</div>`).join('')
export const indexFoes = (me) => `${pageBar(me, 'foes')}<div class="grid">${Object.entries(FOES).map(([k, f]) => {
  const z = ZONES.find((x) => x.guard?.kind === k)
  const met = me.zones.includes(z.id)
  return `<div class="tile food ${met ? '' : 'dark'}" style="--rare:#ff9a8a">${met ? pic(foePictureOf(k)) : '<div class="pic none"></div>'}<b>${met ? f.name : '???'}</b><p>${met ? z.name : ''}</p><span class="tag ${me.foes[k] ? 'on' : ''}">${me.foes[k] ? `${icon('check')}Beaten ${me.foes[k]}x` : met ? `Strength ${short(z.guard.power)}` : ''}</span></div>`
}).join('')}</div>`
export const indexZones = (me) => `${pageBar(me, 'zones')}<div class="zones">${ZONES.map((z) => {
  const seen = me.zones.includes(z.id)
  const found = z.secrets.filter((s) => me.secrets.includes(`${z.id}:${s.id}`)).length
  return `<div class="zone ${seen ? '' : 'shut'}"><i>${z.n}</i><b>${seen ? z.name : '???'}</b><span>${seen ? `${found}/${z.secrets.length} secrets` : ''}</span></div>`
}).join('')}</div>${me.feast ? `<div class="row">${icon('star', 'big')}<div class="grow"><b>The Royal Feast</b><p>Carried home ${me.feast} time${me.feast > 1 ? 's' : ''}. A crown stands on your nest.</p></div></div>` : ''}`
export const HEARTS = FIGHT.hearts
export const FOOD_NAMES = FOODS
