// The Bloxity (Legion) SDK facade. Every SDK call goes through here. Nothing here may throw when the SDK is
// missing: a blocked sdk.bloxity.io leaves the game fully playable on the default avatar.
// Docs: https://docs.bloxity.io/#html5
import { DEV_MODE, GAME_SLUG, GAME_TITLE, SETTINGS, coerceSetting } from './config.js'

export function sdk() {
  if (DEV_MODE) return null
  return (typeof window !== 'undefined' && window.Legion && window.Legion.SDK) || null
}
// Runs an SDK call; undefined when there is no SDK, the call is unknown to it, or it fails.
function ask(fn) {
  try {
    const SDK = sdk()
    return SDK ? fn(SDK) : undefined
  } catch (err) {
    console.debug('[bloxity]', err?.message ?? err)
    return undefined
  }
}

// --- Environment: the platform says where it is; production only when nobody told us ----------------
const PROD = { env: 'prod', apiUrl: 'https://api.bloxity.io', playUrl: 'https://play.bloxity.io', portalUrl: 'https://bloxity.io', staticUrl: 'https://static.bloxity.io' }
export function environment() {
  const told = ask((s) => s.environment()) ?? (typeof window !== 'undefined' ? window.BLOXITY_ENV : null)
  return told && told.apiUrl ? { ...PROD, ...told } : PROD
}

// --- State --------------------------------------------------------------
export const settings = {}
for (const key of Object.keys(SETTINGS)) settings[key] = coerceSetting(key, SETTINGS[key].def)

// `user` is only written from onUserChanged (re-reading getUser()). `ready` flips once auth has settled, so
// the game does not join as a guest a moment before the account arrives.
export const authState = { ready: false, user: null, guest: null }

const unsubscribers = []
const listeners = {}
const on = (name) => (fn) => {
  ;(listeners[name] ??= new Set()).add(fn)
  return () => listeners[name].delete(fn)
}
function emit(name, ...args) {
  for (const fn of listeners[name] ?? []) {
    try {
      fn(...args)
    } catch (err) {
      console.warn('[bloxity] listener threw', err)
    }
  }
}
// The look may have changed (fires on customizer edits, often twice: keep handlers idempotent).
export const onLookChanged = on('look')
export const onSetting = on('setting') // (key, value), already coerced
export const onAuth = on('auth') // (authState)
export const onPlayerEvent = on('player') // (event, data): respawn_request, play_emote, pointer_lock_changed
export const onChat = on('chat') // ({ userId, text, seconds, isLocalPlayer })
export const onBreak = on('break') // (true | false): an ad starts / ends

// --- Auth ---------------------------------------------------------------
// The SDK fires onUserChanged immediately with a null user, then again once the portal handshake answers; a
// null user only settles auth after a grace period.
const GUEST_SETTLE_MS = 2500
let settleTimer = null
let settled = null
const settledPromise = new Promise((r) => (settled = r))
// Resolves once it is known who plays (or that nobody will say).
export const authReady = () => settledPromise

function settleAuth() {
  clearTimeout(settleTimer)
  settleTimer = null
  if (!authState.ready) {
    authState.ready = true
    settled()
  }
  emit('auth', authState)
}
function onUser() {
  const user = ask((s) => s.auth.getUser()) ?? null
  latestEquipped = latestProportions = null // a different account's look must not linger
  authState.user = user
  authState.guest = user ? null : ask((s) => s.auth.getGuest()) ?? null
  if (user || authState.ready) settleAuth()
  else settleTimer ??= setTimeout(settleAuth, GUEST_SETTLE_MS)
}

export const getToken = () => ask((s) => s.auth.getToken()) || ''
export function displayName() {
  const p = authState.user ?? authState.guest
  return p?.displayName || p?.username || p?.name || 'Ant'
}

// --- Init ---------------------------------------------------------------
let initialised = false
// features: { boards } declared on boot
export function init({ boards = [] } = {}) {
  if (initialised) return
  initialised = true
  const SDK = sdk()
  if (!SDK) {
    console.info(DEV_MODE ? '[bloxity] VITE_DEV_MODE=true: no SDK' : '[bloxity] SDK not loaded: playing without it')
    settleAuth()
    return
  }
  const keep = (off) => typeof off === 'function' && unsubscribers.push(off)
  if (ask((s) => (s.init({ gameSlug: GAME_SLUG }), true)) !== true) return settleAuth()
  loadingStep(`Loading ${GAME_TITLE}`)
  for (const key of Object.keys(SETTINGS)) {
    keep(ask((s) => s.settings.listen(key, (raw) => {
      const next = coerceSetting(key, raw)
      if (settings[key] === next) return
      settings[key] = next
      emit('setting', key, next)
    })))
  }
  ask((s) => s.settings.triggerAll?.())
  if (ask((s) => (keep(s.auth.onUserChanged(onUser)), true)) !== true) settleAuth()
  // The event payload wins over getEquipped(), which can lag the event.
  keep(ask((s) => s.avatar.onAvatarChanged((e) => {
    if (e && typeof e === 'object') latestEquipped = e
    emit('look')
  })))
  keep(ask((s) => s.avatar.onProportionsChanged((p) => {
    if (p && typeof p === 'object') latestProportions = p
    emit('look')
  })))
  keep(ask((s) => s.player.onEvent((event, data) => emit('player', event, data))))
  keep(ask((s) => s.chat.onMessage((m) => emit('chat', { userId: String(m.userId ?? ''), text: s.chat.bubbleText(m), seconds: s.chat.bubbleSeconds ?? 4, isLocalPlayer: !!m.isLocalPlayer }))))
  ask((s) => s.game.registerFeature('emotes')) // on boot: the emote button only shows for games that did
  ask((s) => s.leaderboard.define(boards))
  ask((s) => s.ads.onBreakStart(() => emit('break', true)))
  ask((s) => s.ads.onBreakEnd(() => emit('break', false)))
  ask((s) => s.ads.declareScreens({ panel: {}, gameplay: {} }))
}

export function loadingStep(text) {
  ask((s) => s.game.loadingStep(text))
}
let playing = false
// Once, when the game is really playable: the loading screen lifts.
export function startPlaying() {
  if (playing) return
  playing = true
  ask((s) => s.game.loadingEnd())
  ask((s) => s.game.gameplayStart())
  adScreen('gameplay')
}
export function teardown() {
  for (const off of unsubscribers.splice(0)) ask(off)
  if (playing) ask((s) => s.game.gameplayEnd())
}

// --- Look ------------------------------------------------------------------
let latestEquipped = null
let latestProportions = null
// What other players need to draw this one: item ids, proportions, the outfit key. Never URLs.
export function currentLook() {
  const eq = latestEquipped ?? ask((s) => s.avatar.getEquipped()) ?? authState.guest?.avatar?.equipped ?? null
  if (!eq) return ''
  const pr = { ...ask((s) => s.avatar.getProportions()), ...latestProportions }
  const key = ask((s) => s.avatar.getOutfitKey()) || undefined
  return JSON.stringify({ eq, pr, key })
}
export const skinUrlFor = (eq) => ask((s) => s.avatar.getSkinTextureUrlFor(eq)) || null
// A player's own uploaded character: { glbUrl } or null.
export const characterFor = async (eq) => (eq?.characterId && eq.characterId !== '-1' ? (await ask((s) => s.avatar.getCharacterFor(eq))) ?? null : null)

// --- Emotes: clips by id, fetched once ------------------------------------------------------
let emotes = null
export async function emoteClip(id) {
  if (!sdk()) return null
  emotes ??= fetch(`${environment().apiUrl}/v1/avatar/emotes`)
    .then((r) => (r.ok ? r.json() : []))
    .then((d) => new Map((Array.isArray(d) ? d : d.emotes ?? []).map((e) => [e.id ?? e._id, e.clip])))
    .catch(() => {
      emotes = null // try again next time
      return new Map()
    })
  const clip = (await emotes)?.get(id)
  return clip?.tracks && clip.len > 0 ? clip : null
}

// --- Ads -------------------------------------------------------------------------------------
export const adsAvailable = () => ask((s) => s.ads.isAvailable()) === true
// 'gameplay' | 'panel'. skip = positions our own interface needs.
export function adScreen(type, skip = []) {
  ask((s) => s.ads.screen(type, skip.length ? { skip } : undefined))
}
// Both resolve { status, reason?, retryAfterMs?, rewardToken? } and never reject.
const failed = { status: 'error' }
export const showRewarded = async (placement) => (await Promise.resolve(ask((s) => s.ads.showRewarded(placement))).catch(() => failed)) ?? failed
export const watchItem = async (id) => (await Promise.resolve(ask((s) => s.videoRewards.watchItem(id))).catch(() => failed)) ?? failed
export const videoConfig = async () => (await Promise.resolve(ask((s) => s.videoRewards.getConfig())).catch(() => null)) ?? null
export const takePopupTurn = async () => (await Promise.resolve(ask((s) => s.videoRewards.takePopupTurn())).catch(() => false)) === true
export const popupDismissed = () => void ask((s) => s.videoRewards.popupDismissed())

// --- Game server ------------------------------------------------------
// Bloxity hosting has no fixed socket URL: the matchmaker picks a pod with room (or wakes one) and
// the SDK returns its endpoint (the dev channel reaches the dev backend, prod the prod one). Each
// endpoint is pinned to one pod, so net.js builds a new Client per resolve.
export function canResolveServer() {
  try {
    return typeof sdk()?.net?.resolveEndpoint === 'function'
  } catch {
    return false
  }
}
// { endpoint, relayRoomId }: relayRoomId is the matchmaker relay pinning the pod (the endpoint is
// {playUrl}/v1/ws/<relayRoomId>). Rejects (net.js retries with backoff) when the matchmaker can't answer.
export async function resolveServerEndpoint() {
  const userId = authState.user?._id
  const { endpoint, roomId, cold } = await sdk().net.resolveEndpoint(GAME_SLUG, userId ? { userId } : undefined)
  return { endpoint, relayRoomId: roomId, cold: !!cold }
}

// The ?roomId= the page was opened with: the game page's Open Rooms Join button (a bare Colyseus
// room id) or a friend invite (what updateRoom() reported: "<relayRoomId>~<colyseusRoomId>").
export function launchRoomId() {
  try {
    return new URLSearchParams(location.search).get('roomId') || ''
  } catch {
    return ''
  }
}

// Where a launch room lives: { endpoint, roomId, relayRoomId }, or null when it can't be found.
// The matchmaker replaces its relays every few minutes, so the relay in a "relay~room" invite is
// often dead by the time a friend uses it: the cross-pod directory is asked first, and the invite's
// own relay is only the fallback. A full or gone room fails at joinById, and net.js matchmakes.
export async function locateRoom(id) {
  const { playUrl } = environment()
  if (!playUrl || !id) return null
  const base = playUrl.replace(/\/$/, '')
  const [relay, roomId] = id.includes('~') ? id.split('~', 2) : ['', id]
  try {
    const res = await fetch(`${base}/v1/dir/${encodeURIComponent(GAME_SLUG)}/list`)
    const rooms = res.ok ? (await res.json())?.rooms ?? [] : []
    const r = rooms.find((r) => r.colyseusRoomId === roomId)
    if (r) return { endpoint: r.joinUrl, roomId, relayRoomId: r.relayRoomId }
  } catch {
    // No directory: try the invite's relay.
  }
  return relay ? { endpoint: `${base.replace(/^http/i, 'ws')}/v1/ws/${encodeURIComponent(relay)}`, roomId, relayRoomId: relay } : null
}

// Reports the room this player is in ('' = not in a joinable room), so the portal's friend invites
// land in it.
export const updateRoom = (roomId) => void ask((s) => s.game.updateRoom(roomId))
// Friends' toasts: who was here already, who came in.
export const playerInRoom = (name) => void ask((s) => s.game.playerInRoom(name))
export const playerJoined = (name) => void ask((s) => s.game.playerJoined(name))

// --- Portal -----------------------------------------------------------
export const showMenu = () => void ask((s) => s.portal.showMenu(true))

// Where Boxity draws its own controls over the game: the toolbar in the top-left corner and
// the chat feed under it, as [{ id, left, top, width, height }] in CSS px. fn runs now and on
// every change (resize, toolbar change). Without the SDK (dev mode, blocked CDN) it gets the
// default footprint the SDK itself assumes until the portal reports, so the HUD is laid out
// the same everywhere. Returns an unsubscribe.
export function onReservedAreas(fn) {
  try {
    const off = sdk()?.ui?.onReservedAreasChange?.((areas) => fn(Array.isArray(areas) ? areas : []))
    if (typeof off === 'function') return off
  } catch {
    // Fall back to the estimate below.
  }
  const update = () => fn(estimatedReservedAreas(window.innerWidth, window.innerHeight))
  window.addEventListener('resize', update)
  update()
  return () => window.removeEventListener('resize', update)
}

// The SDK's estimate (legion-sdk ui.estimatedAreas): an 8 px margin round one row of buttons,
// the whole width on narrow phones, and the chat feed under it.
export function estimatedReservedAreas(w, h) {
  const compact = w < 640 || h <= 500
  const toolbarHeight = 16 + (w < 640 ? 32 : w < 768 ? 40 : 44)
  const chatWidth = compact ? Math.min(w * 0.7, 260) : Math.min(w * 0.8, 360)
  return [
    { id: 'toolbar', left: 0, top: 0, width: Math.min(w, w < 480 ? w : 330), height: toolbarHeight },
    { id: 'chat', left: 0, top: toolbarHeight, width: Math.round(chatWidth + 8), height: compact ? 140 : 180 },
  ]
}
