// Rewarded videos: items in the shop, an extra spin, doubling a good delivery, and the small card that offers
// one now and then. Boxity plays the ad and the server checks it; the browser only asks. Nothing of this shows
// without ads or without the real server.
import * as bloxity from '../bloxity.js'
import { VIDEO_ITEMS } from '../game/data.js'
import { ownsCosmetic } from '../game/rules.js'
import { icon, short } from './icons.js'
import { cosmeticPicture } from './thumb.js'

export function createVideos({ client, hud, audio, windows, online }) {
  let config = null
  let busy = false
  let waitUntil = 0 // ms: the platform's pause between videos
  const ready = () => online() && bloxity.adsAvailable()

  // --- The card --------------------------------------------------------------------------------------
  const card = document.createElement('div')
  card.className = 'offer'
  card.hidden = true
  card.innerHTML = `<button class="go" type="button"></button><button class="x" type="button" aria-label="Close">${icon('close')}</button>`
  document.body.append(card)
  const go = card.querySelector('.go')
  let left = 0
  let pressed = null
  let dismissed = null
  function show(html, seconds, onPress, onDismiss = null) {
    go.innerHTML = html
    pressed = onPress
    dismissed = onDismiss
    left = seconds
    card.hidden = false
    void card.offsetWidth
    card.classList.add('show')
    audio.play('open', { vol: 0.5 })
  }
  function hide() {
    left = 0
    pressed = dismissed = null
    card.classList.remove('show')
    setTimeout(() => left <= 0 && (card.hidden = true), 260)
  }
  go.addEventListener('click', () => {
    const fn = pressed
    hide()
    fn?.()
  })
  card.querySelector('.x').addEventListener('click', () => {
    dismissed?.()
    hide()
  })

  // --- Playing one ----------------------------------------------------------------------------------------
  async function play(ad, onDone) {
    if (busy) return
    if (Date.now() < waitUntil) return hud.say(`Next video in ${Math.ceil((waitUntil - Date.now()) / 1000)} s`, 'bad')
    busy = true
    const r = await ad()
    busy = false
    if (r.status === 'completed' && r.rewardToken) return onDone(r.rewardToken)
    if (r.reason === 'cooldown' && r.retryAfterMs > 0) {
      waitUntil = Date.now() + r.retryAfterMs
      hud.say(`Next video in ${Math.ceil(r.retryAfterMs / 1000)} s`, 'bad')
    } else hud.say('No video right now, try again later', 'bad')
  }

  function list() {
    if (!ready()) return []
    // Boxity's admins decide what is on, the order and the price.
    if (!config) return VIDEO_ITEMS
    if (config.enabled === false) return []
    return config.items.filter((i) => i.enabled !== false).map((i) => ({ ...VIDEO_ITEMS.find((v) => v.id === i.id), videos: i.videos, best: i.best })).filter((i) => i.id)
  }
  const watch = (id) => play(() => bloxity.watchItem(id), (token) => client.send('video', { id, token }))

  let popupAt = 45
  let asking = false
  return {
    list,
    watch,
    canSpin: ready,
    spin: () => play(() => bloxity.showRewarded('extra-spin'), (token) => client.send('extra-spin', { token })),
    async refresh() {
      if (!ready()) return
      config = (await bloxity.videoConfig()) ?? config
      windows().draw()
    },
    refused() {},
    offerDouble(cookies) {
      if (!ready() || busy || left > 0) return
      show(`${icon('video')}<span>Double it!<small>+${short(cookies)} Cookies</small></span>`, 9, () => play(() => bloxity.showRewarded('double-delivery'), (token) => client.send('double', { token })))
    },
    update(dt) {
      if (left > 0 && (left -= dt) <= 0) hide()
      popupAt -= dt
      if (popupAt > 0 || asking) return
      popupAt = 10
      // Only in a calm moment, and never while the game is still being learned.
      const me = client.state.me
      const calm = me && me.ants >= 3 && left <= 0 && !busy && !windows().open && !client.mine()?.colony.loads.length
      if (!calm || !ready()) return
      asking = true
      bloxity.videoConfig().then(async (c) => {
        config = c ?? config
        if (config?.popup?.enabled === false) return
        const open = list().filter((v) => !(v.kind === 'permanent' && ownsCosmetic(me, ...v.item)))
        const item = open.find((v) => me.video[v.id] > 0) ?? open[Math.floor(Math.random() * open.length)]
        if (!item || !(await bloxity.takePopupTurn())) return
        const art = item.item ? `<img class="pic" src="${cosmeticPicture(...item.item)}" alt="">` : icon('cookie')
        show(`${art}<span>${item.name}<small>Free: ${me.video[item.id] ?? 0}/${item.videos} videos</small></span>`, config?.popup?.showSec ?? 8, () => watch(item.id), bloxity.popupDismissed)
      }).finally(() => (asking = false))
    },
  }
}
