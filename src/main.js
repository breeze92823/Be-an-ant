import { Clock, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three'
import { CAMERA, COARSE_POINTER, DETAIL, graphicsPreset, RENDER } from './config.js'
import * as bloxity from './bloxity.js'
import { freeze, install as installInput, inputState, onKey, releaseAll, releaseLock } from './input.js'
import { installTouch } from './touch.js'
import { createPlayerBody, interpolate as interpolatePlayer, player, resetPlayer } from './player.js'
import { getYaw, setYaw, setCameraSensitivity, syncYawToPlayer, update as updateCamera } from './camera.js'
import { initPhysics, stepPhysics, world as physicsWorld } from './physics.js'
import { createLighting } from './lighting.js'
import { createPostFx } from './postfx.js'
import { uniforms } from './world/materials.js'
import { setDetail } from './world/geo.js'
import { createLawn } from './world/ground.js'
import { World } from './world/zone.js'
import { FoeView } from './foes/view.js'
import { createScenes } from './scenes.js'
import { ground, here } from './area.js'
import { Plots } from './world/plots.js'
import { createTreat } from './world/treat.js'
import { Swarm } from './ant/swarm.js'
import { FoodView } from './food/view.js'
import { Particles } from './fx/particles.js'
import { createFlyCookies } from './fx/flycookies.js'
import { createArrow } from './fx/arrow.js'
import { createLife } from './fx/life.js'
import { audio } from './audio/audio.js'
import { BOARDS, EGGS, FOES } from './game/data.js'
import { Labels } from './ui/labels.js'
import { createHud } from './ui/hud.js'
import { createWindows } from './ui/windows.js'
import { icon, short } from './ui/icons.js'
import { initThumbs } from './ui/thumb.js'
import { createQuality } from './quality.js'
import { createClient } from './client.js'
import { startSession } from './net/session.js'
import { createVideos } from './ui/videos.js'

// Boot order: Bloxity SDK -> renderer -> Rapier (async wasm) -> garden -> client -> connection -> loop.
// The SDK is optional at every step.
setDetail(COARSE_POINTER ? DETAIL.phone : 1)
let preset = graphicsPreset(bloxity.settings.graphics_quality)
let lighting = null
let lawn = null
let client = null
let hud = null
let fx = null
let swarm = null
let foods = null
const quality = createQuality(applyQuality)

const renderer = new WebGLRenderer({ antialias: preset.antialias, powerPreference: 'high-performance' })
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = NeutralToneMapping
renderer.toneMappingExposure = RENDER.exposure
renderer.shadowMap.enabled = preset.shadows
renderer.shadowMap.type = PCFSoftShadowMap
renderer.info.autoReset = false
document.body.appendChild(renderer.domElement)
const scene = new Scene()
const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)
const postfx = createPostFx(renderer, scene, camera)
postfx.configure(preset)
initThumbs(renderer)

function applyQuality() {
  const q = quality.current()
  const shadows = preset.shadows && q.shadows
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.dpr) * q.dpr)
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = shadows
    scene.traverse((o) => o.material && (o.material.needsUpdate = true))
  }
  lighting?.setShadows({ ...preset, shadows })
  lawn?.setCount(preset.lawn * q.lawn)
  if (fx) fx.scale = preset.particles * q.particles
  if (swarm) swarm.near = preset.near
  foods?.setShadows(preset.bloom)
  client?.setCaps()
  resize()
}
function resize() {
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setSize(w, h)
  postfx.setSize(w, h)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  fx?.resize(h * renderer.getPixelRatio())
}
window.addEventListener('resize', resize)

// Settings come from the portal's settings menu (or their defaults offline).
function applySetting(key, value) {
  if (key === 'camera_sensitivity') setCameraSensitivity(value)
  else if (key === 'master_volume') audio.setVolume('master', value)
  else if (key === 'music_volume') audio.setVolume('music', value)
  else if (key === 'graphics_quality') {
    preset = graphicsPreset(value)
    postfx.configure(preset)
    quality.reset()
    applyQuality()
  } else if (key === 'show_fps') hud?.setFps(value ? quality.fps : null)
}
bloxity.onSetting(applySetting)
bloxity.init({ boards: BOARDS })

// --- Physics + garden --------------------------------------------------------
bloxity.loadingStep('Digging tunnels')
await initPhysics()
lighting = createLighting(scene, renderer, preset)
lawn = createLawn(scene, 7000)
bloxity.loadingStep('Growing the garden')
const plots = new Plots(scene)
document.fonts?.load?.('700 40px Fredoka').then(() => plots.redraw()).catch(() => {})
createPlayerBody()
swarm = new Swarm(scene)
fx = new Particles(scene)
const labels = new Labels()
foods = new FoodView(scene)
const treat = createTreat(scene)
const arrow = createArrow(scene)
const life = createLife(scene, fx)
const foes = new FoeView(scene)
const scenes = createScenes({ audio })
const world = new World(scene, { plots, treat, life, lawn, lighting })
world.load('garden')

// --- Interface ---------------------------------------------------------------
let windows = null
hud = createHud({ onOpen: (id) => windows.show(id) })
const touch = installTouch({ onDrop: () => client.drop(), onSecond: () => client.second() })
bloxity.onReservedAreas((areas) => hud.setAreas(areas))
let landed = 0
const fly = createFlyCookies(hud, (amount, i) => {
  hud.landCookies(amount)
  // A rising run of notes as they arrive.
  landed = i === 0 ? 0 : landed + 1
  audio.play('coin', { vol: 0.42, rate: 0.84 + landed * 0.045, vary: 0 })
})

client = createClient({
  scene, camera, plots, foods, swarm, hud, fx, fly, audio, labels, arrow, life, treat, touch, world, foes, scenes,
  foeName: (k) => FOES[k].name,
  // Something waits for a player who comes back.
  welcomeBack(me) {
    if (!me.away) return
    const h = Math.max(1, Math.round(me.away.h))
    hud.card({ icon: 'cookie', title: 'Welcome back!', text: `Your ants gathered ${short(me.away.c)} Cookies in ${h} hour${h > 1 ? 's' : ''}`, go: 'Collect', stay: true }, () => {
      client.send('collect')
      hud.closeCard()
    })
  },
  windows: () => windows,
  followers: () => preset.followers,
  onKnobs(k) {
    lighting.setKnobs(k)
    life.setWeather(k.weather)
  },
  onHere: (p) => bloxity.playerInRoom(p.name),
  onJoin: (p) => bloxity.playerJoined(p.name),
  onBigDelivery: (cookies) => videos.offerDouble(cookies),
  onVideoRefused: () => videos.refused(),
  async onEmote(v, id) {
    if (!v || (v.local && v.emoting === id)) return
    v.hero.playEmote(await bloxity.emoteClip(id))
  },
})
const videos = createVideos({ client, hud, audio, windows: () => windows, online: () => client.state.link?.mode === 'online' })
windows = createWindows({
  me: () => client.state.me,
  zone: () => here.area.id,
  say: (text) => hud.say(text, 'bad'),
  way: (q) => client.showWay(q),
  wayZone: (z) => (client.state.want = { until: performance.now() + 60000, spot: { zone: z, food: null } }),
  travel: (z) => client.journey.travel(z),
  hatch(egg, n, auto) {
    const J = client.journey.state
    const once = () => client.send('egg', { id: egg, n, at: client.state.me.stats.eggs })
    J.auto = auto
    once()
    if (!auto) return
    // Goes on until something is pressed, the Cookies run out, or the player walks away.
    const stop = () => {
      J.auto = false
      clearInterval(timer)
    }
    const timer = setInterval(() => {
      if (!J.auto || client.state.me.cookies < EGGS[egg].price || client.state.me.sp.length >= 150 || here.area.id !== EGGS[egg].zone || Math.hypot(inputState.move.x, inputState.move.z) > 0.1) return stop()
      if (!scenes.on) once()
    }, 2300)
    setTimeout(() => window.addEventListener('pointerdown', stop, { once: true }), 400)
  },
  now: () => client.serverNow(),
  send: client.send,
  sound: (name) => audio.play(name, { vol: 0.6 }),
  poor: (need) => {
    audio.play('no', { vol: 0.5 })
    hud.say(`${short(need)} more ${icon('cookie')} needed`, 'bad')
  },
  videos,
  onOpen() {
    releaseLock() // opened by a key: its buttons need the cursor
    videos.refresh()
    // Banners stay off the side our panel is on.
    const portrait = document.body.classList.contains('ui-portrait')
    bloxity.adScreen('panel', portrait ? ['bottom-left', 'bottom-center', 'bottom-right'] : ['top-right', 'middle-right', 'bottom-right'])
  },
  onClose: () => bloxity.adScreen('gameplay'),
})
installInput(() => bloxity.showMenu(), renderer.domElement, () => windows.close())
onKey('KeyQ', () => client.drop())
onKey('KeyR', () => client.home())
for (const [key, id] of [['Digit1', 'shop'], ['Digit2', 'quests'], ['Digit3', 'index'], ['Digit4', 'gift'], ['KeyB', 'bag'], ['KeyT', 'ants']]) onKey(key, () => !hud.buttons[id].hidden && windows.show(id))
onKey('KeyF', () => client.second())
onKey('KeyO', () => client.oddsHere())
bloxity.onPlayerEvent(async (event, data) => {
  if (event === 'respawn_request') client.home()
  else if (event === 'pointer_lock_changed') {
    // false = the portal opened something over the game.
    if (data === false) {
      releaseLock()
      releaseAll()
    }
  }
  else if (event === 'play_emote' && typeof data === 'string') {
    const v = client.mine()
    if (!v) return
    v.emoting = data
    v.hero.playEmote(await bloxity.emoteClip(data))
    client.send('emote', { id: data })
  }
})
bloxity.onChat((m) => {
  const v = m.isLocalPlayer ? client.mine() : client.byAccount(m.userId)
  if (v) client.talk(v, m.text, m.seconds)
})
// An ad: hands off the controls and silence; the garden, and what is being carried, go on.
bloxity.onBreak((on) => {
  freeze('ad', on)
  releaseAll()
  audio.pause('ad', on)
  if (on) {
    windows.close(true)
    releaseLock()
  }
})

// --- Sound: unlocked by the first touch or key, silent while the tab is hidden ---------------------
for (const ev of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(ev, () => audio.unlock(), { capture: true })
document.addEventListener('visibilitychange', () => {
  audio.pause('hidden', document.hidden)
  if (document.hidden) releaseAll()
})

// --- Connection -------------------------------------------------------------------
startSession({ client, ui: { status: hud.status, say: hud.say }, onSim: import.meta.env.DEV ? (sim) => devTools(sim) : null })

for (const key of Object.keys(bloxity.settings)) applySetting(key, bloxity.settings[key])
applyQuality()

// A lost WebGL context comes back by itself; nothing is drawn meanwhile.
let lost = false
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  lost = true
})
renderer.domElement.addEventListener('webglcontextrestored', () => {
  lost = false
  applyQuality()
})

// --- Loop -------------------------------------------------------------------
const clock = new Clock()
const info = { calls: 0, tris: 0 }
let debug = null
let fpsAt = 0
let first = false
setTimeout(() => bloxity.startPlaying(), 20000) // whatever happens, the loading screen lifts
function frame() {
  const raw = clock.getDelta()
  const dt = Math.min(raw, 0.1) // clamp huge frames (tab switch, breakpoint)
  const t = clock.elapsedTime
  if (lost) return
  quality.frame(raw)
  const slow = dt * client.pace(dt)
  stepPhysics(slow)
  interpolatePlayer()
  uniforms.uTime.value = t % 3600
  const p = player.renderPosition
  uniforms.uFocus.value.set(p.x, p.y + 1.2, p.z)
  updateCamera(camera, dt)
  camera.updateMatrixWorld()
  scenes.update(dt)
  client.update(slow, t)
  plots.update(dt, t, camera)
  fx.update(slow, t)
  fly.update(dt)
  labels.update(camera, t)
  lighting.update(dt, p)
  renderer.info.reset()
  postfx.render()
  info.calls = renderer.info.render.calls
  info.tris = renderer.info.render.triangles
  videos.update(dt)
  debug?.(performance.now())
  if (bloxity.settings.show_fps && t > fpsAt) {
    fpsAt = t + 0.5
    hud.setFps(quality.fps)
  }
  if (!first && client.mine()?.dressed) {
    first = true
    bloxity.startPlaying()
  }
}
renderer.setAnimationLoop(frame)
window.addEventListener('pagehide', bloxity.teardown)

// --- Dev only -----------------------------------------------------------------
if (import.meta.env.DEV) devTools(null) // once more with the simulation when playing offline
async function devTools(sim) {
  const q = new URLSearchParams(location.search)
  if (sim && q.has('bots')) (await import('./dev/bots.js')).addBots(sim, Math.min(5, Number(q.get('bots')) || 5), Number(q.get('botants')) || 0)
  const { createDebug } = await import('./debug.js')
  debug ??= createDebug(renderer, () => ({ fps: quality.fps.toFixed(0), calls: info.calls, tris: info.tris, ants: swarm.drawn, 'quality step': quality.step, dpr: renderer.getPixelRatio().toFixed(2), sounds: audio.stats().voices, music: audio.stats().music, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }))
  // Gives the local player anything, e.g. __game.cheat({ cookies: 1e6 })
  const cheat = (patch) => {
    const p = sim.players.get('me')
    Object.assign(p.profile, patch)
    sim.me(p)
    sim.info(p)
  }
  const teleport = (x, z, f = player.facing) => {
    const p = sim.players.get('me')
    p.x = x
    p.z = z
    p.y = ground(x, z)
    resetPlayer({ x, y: p.y + 0.05, z }, f)
    syncYawToPlayer()
  }
  // Waits while the game runs; `each` is called every frame and ends the wait by returning true. Browsers slow
  // down pages that are covered by another window: with ?pump the test drives the loop itself.
  const pump = (seconds, each) => new Promise((resolve) => {
    if (!q.has('pump')) {
      const start = performance.now()
      const step = () => (each?.() === true || performance.now() - start > seconds * 1000 ? resolve() : requestAnimationFrame(step))
      return requestAnimationFrame(step)
    }
    renderer.setAnimationLoop(null)
    const ch = new MessageChannel()
    const t0 = performance.now()
    let last = 0
    ch.port1.onmessage = () => {
      const now = performance.now()
      if (now - last >= 15.5) {
        last = now
        if (each?.() === true || now - t0 > seconds * 1000) {
          renderer.setAnimationLoop(frame)
          return resolve()
        }
        frame()
      }
      ch.port2.postMessage(0)
    }
    ch.port2.postMessage(0)
  })
  // Autopilot for tests: walks to (x, z); resolves when there (or after `max` s).
  const go = async (x, z, { near = 1, run = true, max = 25 } = {}) => {
    let d = 0
    await pump(max, () => {
      let dx = x - player.position.x
      let dz = z - player.position.z
      d = Math.hypot(dx, dz)
      if (d < near) return true
      // Round big things in the way.
      for (const o of here.area.props) {
        if (!o.r) continue
        const ox = o.x - player.position.x
        const oz = o.z - player.position.z
        const od = Math.hypot(ox, oz)
        const side = (dx * oz - dz * ox) / d
        if (od < o.r + 4 && od < d + 2 && dx * ox + dz * oz > 0 && Math.abs(side) < o.r + 1.6) {
          const s = side > 0 ? 1 : -1
          ;[dx, dz] = [dx + dz * s * 1.6, dz - dx * s * 1.6]
        }
      }
      d = Math.hypot(dx, dz)
      const yaw = getYaw()
      inputState.move.x = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d
      inputState.move.z = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d
      inputState.sprint = run && d > 4
    })
    inputState.move.x = inputState.move.z = 0
    inputState.sprint = false
    return Math.hypot(x - player.position.x, z - player.position.z)
  }
  const use = async (seconds) => {
    inputState.action = true
    await pump(seconds)
    inputState.action = false
    await pump(0.06)
  }
  const shot = async (name, pos, at, w = 1280, h = 720) => {
    const old = [camera.position.clone(), camera.quaternion.clone()]
    renderer.setPixelRatio(1)
    renderer.setSize(w, h, false)
    postfx.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (pos) {
      camera.position.set(...pos)
      camera.lookAt(...at)
      camera.updateMatrixWorld()
    }
    renderer.info.reset()
    postfx.render()
    const stats = [renderer.info.render.calls, renderer.info.render.triangles]
    const blob = await new Promise((r) => renderer.domElement.toBlob(r, 'image/jpeg', 0.85))
    camera.position.copy(old[0])
    camera.quaternion.copy(old[1])
    applyQuality()
    await fetch(`http://127.0.0.1:8765/${name}.jpg`, { method: 'POST', body: blob })
    return stats
  }
  window.__game = { sim, client, player, scene, renderer, camera, quality, plots, foods, swarm, hud, windows, audio, fx, treat, world, foes, scenes, labels, here, info, inputState, cheat, teleport, shot, go, use, pump, yaw: getYaw, turn: (a) => setYaw(a), colliders: () => physicsWorld.colliders.len() }
  if (sim && q.has('tour')) window.T = (await import('./dev/tour.js')).createTour(window.__game)
}
