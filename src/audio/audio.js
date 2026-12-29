// The sound engine: one AudioContext, one music player with two layers in step, one march loop for all ants,
// and a small voice manager for effects.
//   music (calm + lively) -> musicBus -> duck \
//   effects, march        -> fxBus -------------> master -> limiter -> out -> speakers
import { AUDIO } from '../config.js'
import { RECIPES } from './synth.js'

let ctx = null
let master = null
let out = null
let musicBus = null
let duckBus = null
let fxBus = null
let march = null
let music = null // { calm: gain, lively: gain }: created once, never twice
let unlocked = false
let loading = false
const buffers = {}
const voices = [] // { src, gain, name, vol, until }
const lastAt = {}
const vol = { master: 0.8, music: 0.8 }
let paused = new Set() // reasons to be silent: 'hidden', 'ad'
let lively = 0
let zoneNow = 0 // the zone whose layer should play (0 = the yard: none)
let fightNow = 0
const extra = {} // 'zone' | 'fight' -> { src, gain, id }
let musicAt = 0 // when the loops began: every later layer joins in step
let worker = null
let waiting = null

const ok = () => ctx && unlocked && !paused.size && ctx.state === 'running'

function build() {
  if (ctx) return true
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return false
  try {
    ctx = new AC({ latencyHint: 'interactive' })
  } catch {
    return false
  }
  const limiter = ctx.createDynamicsCompressor()
  Object.assign(limiter.threshold, { value: -9 })
  limiter.knee.value = 6
  limiter.ratio.value = 16
  limiter.attack.value = 0.002
  limiter.release.value = 0.16
  master = ctx.createGain()
  master.gain.value = 0
  musicBus = ctx.createGain()
  duckBus = ctx.createGain()
  fxBus = ctx.createGain()
  musicBus.gain.value = vol.music * AUDIO.musicLevel
  fxBus.gain.value = AUDIO.fxLevel
  musicBus.connect(duckBus).connect(master)
  fxBus.connect(master)
  // The compressor adds make-up gain of its own; this keeps its peaks under full scale.
  out = ctx.createGain()
  out.gain.value = AUDIO.outLevel
  master.connect(limiter).connect(out).connect(ctx.destination)
  return true
}

// Buffers are made a few at a time so loading never freezes a frame for long.
async function prepare() {
  if (loading) return
  loading = true
  for (const [name, make] of Object.entries(RECIPES)) {
    buffers[name] = make(ctx)
    await new Promise((r) => setTimeout(r, 0))
  }
  startMarch()
  try {
    const worker = new Worker(new URL('./music.worker.js', import.meta.url), { type: 'module' })
    const rate = AUDIO.musicRate
    const done = await new Promise((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data)
      worker.onerror = reject
      worker.postMessage({ rate })
    })
    worker.terminate()
    startMusic(done, rate)
    wantLayer('fight', 'fight')
    wantLayer('zone', zoneNow)
  } catch (err) {
    console.warn('[audio] no music', err)
  }
}
function startMusic(layers, rate) {
  if (music) return
  music = {}
  const at = ctx.currentTime + 0.12
  musicAt = at
  for (const name of ['calm', 'lively']) {
    const buf = ctx.createBuffer(2, layers[name][0].length, rate)
    buf.copyToChannel(layers[name][0], 0)
    buf.copyToChannel(layers[name][1], 1)
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(gain).connect(musicBus)
    src.start(at)
    music[name] = gain.gain
  }
  mixMusic(3)
}
// One more layer on top of the garden's two, rendered when it is needed and freed when the zone is left.
const queue = []
function wantLayer(slot, id) {
  if (!music || extra[slot]?.id === id) return
  const old = extra[slot]
  if (old) {
    old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.5)
    old.src.stop(ctx.currentTime + 2.2)
    old.src.onended = () => {
      old.gain.disconnect()
      old.src.buffer = null
    }
    delete extra[slot]
  }
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i][0] === slot) queue.splice(i, 1)
  if (!id) return
  queue.push([slot, id])
  nextLayer()
}
function nextLayer() {
  if (waiting || !queue.length) return
  waiting = queue.shift()
  try {
    worker ??= new Worker(new URL('./music.worker.js', import.meta.url), { type: 'module' })
  } catch {
    waiting = null
    return
  }
  worker.onmessage = ({ data }) => {
    const [slot, id] = waiting
    waiting = null
    if (slot === 'fight' || id === zoneNow) startLayer(slot, id, data.layer)
    nextLayer()
  }
  worker.onerror = () => {
    waiting = null
    nextLayer()
  }
  worker.postMessage({ rate: AUDIO.musicRate, zone: waiting[1] })
}
function startLayer(slot, id, [l, r]) {
  const buf = ctx.createBuffer(2, l.length, AUDIO.musicRate)
  buf.copyToChannel(l, 0)
  buf.copyToChannel(r, 1)
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const gain = ctx.createGain()
  gain.gain.value = 0
  src.connect(gain).connect(musicBus)
  const at = ctx.currentTime + 0.1
  src.start(at, (((at - musicAt) % buf.duration) + buf.duration) % buf.duration)
  extra[slot] = { src, gain, id }
  mixMusic(3)
}
// Equal-power crossfade between the two running layers.
function mixMusic(seconds = 2.5) {
  if (!music) return
  const t = ctx.currentTime
  music.calm.setTargetAtTime(Math.cos((lively * Math.PI) / 2), t, seconds / 3)
  music.lively.setTargetAtTime(Math.sin((lively * Math.PI) / 2), t, seconds / 3)
  extra.zone?.gain.gain.setTargetAtTime(0.75 - fightNow * 0.45, t, seconds / 3)
  extra.fight?.gain.gain.setTargetAtTime(fightNow * 0.8, t, fightNow ? 0.25 : 1)
}
function startMarch() {
  if (march) return
  const src = ctx.createBufferSource()
  src.buffer = buffers.march
  src.loop = true
  const gain = ctx.createGain()
  gain.gain.value = 0
  src.connect(gain).connect(fxBus)
  src.start()
  march = { src, gain }
}

function fadeMaster(on, seconds) {
  if (!ctx) return
  const t = ctx.currentTime
  master.gain.cancelScheduledValues(t)
  master.gain.setValueAtTime(master.gain.value, t)
  master.gain.linearRampToValueAtTime(on ? vol.master : 0, t + seconds)
}
let suspendTimer = 0
function applyPause() {
  if (!ctx || !unlocked) return
  clearTimeout(suspendTimer)
  if (paused.size) {
    fadeMaster(false, 0.12)
    suspendTimer = setTimeout(() => paused.size && ctx.suspend().catch(() => {}), 180)
  } else {
    ctx.resume().then(() => fadeMaster(true, 0.35)).catch(() => {})
  }
}

export const audio = {
  // Called from the first tap or key.
  unlock() {
    if (unlocked || !build()) return
    unlocked = true
    ctx.resume().catch(() => {})
    if (!paused.size) fadeMaster(true, 0.6)
    prepare()
  },
  setVolume(key, value) {
    vol[key] = value / 100
    if (!ctx) return
    if (key === 'master') {
      if (!paused.size) master.gain.setTargetAtTime(vol.master, ctx.currentTime, 0.05)
    } else musicBus.gain.setTargetAtTime(vol.music * AUDIO.musicLevel, ctx.currentTime, 0.05)
  },
  // reason: 'hidden' (tab), 'ad' (break). Sound returns when no reason is left.
  pause(reason, on) {
    if (on) paused.add(reason)
    else paused.delete(reason)
    applyPause()
  },
  // vol 0..1, rate = pitch, vary = random pitch spread
  play(name, { vol: v = 1, rate = 1, vary = 0.05, delay = 0 } = {}) {
    if (!ok() || !buffers[name] || v < 0.02) return
    const now = ctx.currentTime
    if (now + delay - (lastAt[name] ?? -1) < AUDIO.gap) return
    for (let i = voices.length - 1; i >= 0; i--) if (voices[i].until < now) voices.splice(i, 1)
    const same = voices.filter((x) => x.name === name)
    const crowd = voices.length >= AUDIO.voices ? voices : same.length >= AUDIO.same ? same : null
    if (crowd) {
      // Full: the quietest gives way, unless this one is quieter still.
      const weak = crowd.reduce((a, b) => (b.vol < a.vol ? b : a))
      if (weak.vol > v) return
      weak.gain.gain.cancelScheduledValues(now)
      weak.gain.gain.setTargetAtTime(0, now, 0.008)
      weak.src.stop(now + 0.05)
      voices.splice(voices.indexOf(weak), 1)
    }
    lastAt[name] = now + delay
    const src = ctx.createBufferSource()
    src.buffer = buffers[name]
    src.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * vary)
    const gain = ctx.createGain()
    gain.gain.value = v
    src.connect(gain).connect(fxBus)
    src.start(now + delay)
    src.onended = () => gain.disconnect()
    voices.push({ src, gain, name, vol: v, until: now + delay + src.buffer.duration / src.playbackRate.value })
  },
  // Big moments: the music steps back for a while.
  duck(seconds = 1.6, to = 0.35) {
    if (!ok()) return
    const t = ctx.currentTime
    const g = duckBus.gain
    g.cancelScheduledValues(t)
    g.setTargetAtTime(to, t, 0.06)
    g.setTargetAtTime(1, t + seconds, 0.5)
  },
  // Every frame: k = 0..1 loudness of all marching ants, pace = steps speed.
  march(k, pace) {
    if (!march || !ok()) return
    const t = ctx.currentTime
    march.gain.gain.setTargetAtTime(k * AUDIO.marchLevel, t, 0.08)
    march.src.playbackRate.setTargetAtTime(0.75 + pace * 0.5, t, 0.1)
  },
  setMood(k) {
    if (Math.abs(k - lively) < 0.2 && k !== 0 && k !== 1) return
    if (k === lively) return
    lively = k
    if (ctx) mixMusic()
  },
  // The layer of a zone (0 = none). Both garden layers go on underneath, in step.
  setZone(id) {
    if (id === zoneNow) return
    zoneNow = id
    if (ctx) wantLayer('zone', id)
  },
  setFight(on) {
    if (on === fightNow) return
    fightNow = on
    if (ctx) mixMusic(1.2)
  },
  stats: () => ({ layers: Object.keys(extra).length, state: ctx?.state ?? 'none', voices: voices.filter((x) => ctx && x.until > ctx.currentTime).length, music: music ? 1 : 0, march: march ? 1 : 0, buffers: Object.keys(buffers).length, master: master ? Math.round(master.gain.value * 100) / 100 : 0, paused: [...paused] }),
  // Dev: an analyser on the output, to measure peaks.
  tap() {
    const a = ctx.createAnalyser()
    a.fftSize = 2048
    out.connect(a)
    return a
  },
}
