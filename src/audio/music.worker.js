// Composes and renders the garden music: two layers of exactly the same length and tempo, so they can be
// crossfaded while both keep playing. Posts { calm: [L, R], lively: [L, R] }.
const TAU = Math.PI * 2
const N = (m) => 440 * 2 ** ((m - 69) / 12)
const BPM = 104
const EIGHTH = 60 / BPM / 2
const BARS = 16
const C = [60, 64, 67]
const G = [55, 59, 62]
const Am = [57, 60, 64]
const F = [53, 57, 60]
const Em = [52, 55, 59]
const CHORDS = [C, G, Am, F, C, Em, F, G, Am, F, C, G, F, G, C, C]
const _ = 0
const TUNE = [
  [67, _, 69, 67, _, 64, _, _], [62, _, 64, 62, _, 59, _, _], [60, _, 62, 64, _, 69, _, 67], [69, _, 67, 65, _, 60, _, _],
  [67, _, 69, 67, _, 72, _, _], [71, _, 69, 67, _, 64, _, _], [65, _, 67, 69, _, 72, _, 69], [67, _, _, 62, 64, 62, _, _],
  [76, _, 74, 72, _, 69, _, _], [72, _, 69, 65, _, 69, _, _], [67, _, 72, 76, _, 74, 72, _], [74, _, 71, 67, _, _, _, _],
  [69, _, 72, 69, _, 65, _, 69], [71, _, 74, 71, _, 67, _, 71], [72, _, 67, 64, _, 67, _, _], [72, _, _, _, _, _, _, _],
]

// How each zone colours the tune: [instrument, octave shift, density, brightness]. Same tempo, length and harmony as the
// two garden layers, so every zone's layer can run in step with them.
const ZONE = [null, ['pluck', 12, 1, 0.7], ['whistle', 12, 0.6, 0.5], ['glass', 0, 0.5, 0.3], ['harp', 12, 1, 0.4], ['flute', 12, 0.6, 0.4], ['wood', 0, 1, 0.8], ['whistle', 0, 0.5, 0.4], ['piano', 0, 0.8, 0.5], ['toy', 24, 1, 0.9], ['glass', 12, 0.8, 0.6], ['toy', 12, 0.5, 0.3], ['wood', 12, 1, 0.9], ['glass', 24, 0.6, 0.8]]

self.onmessage = ({ data: { rate, zone } }) => {
  const len = Math.round(BARS * 8 * EIGHTH * rate)
  const layer = () => [new Float32Array(len), new Float32Array(len)]
  const calm = layer()
  const lively = layer()
  let seed = 12345
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  // Notes wrap round the loop's end, tails included, so there is no seam.
  const put = (out, at, seconds, pan, vol, fn) => {
    const start = Math.round(at * rate)
    const n = Math.round(seconds * rate)
    const l = vol * Math.cos(((pan + 1) * Math.PI) / 4)
    const r = vol * Math.sin(((pan + 1) * Math.PI) / 4)
    const fade = rate * 0.02
    for (let i = 0; i < n; i++) {
      const k = (start + i) % len
      const v = fn(i / rate, i) * (i > n - fade ? (n - i) / fade : 1)
      out[0][k] += v * l
      out[1][k] += v * r
    }
  }
  const marimba = (out, at, m, vol, pan) => {
    const f = N(m)
    put(out, at, 0.9, pan, vol, (t) => (Math.sin(TAU * f * t) + 0.28 * Math.sin(TAU * f * 3.95 * t) * Math.exp(-t * 26)) * Math.min(1, t / 0.003) * Math.exp(-t * 6))
  }
  // Karplus-Strong pluck: a soft nylon string.
  const pluck = (out, at, m, vol, pan, bright = 0.5) => {
    const period = Math.round(rate / N(m))
    const line = new Float32Array(period)
    let low = 0
    for (let i = 0; i < period; i++) line[i] = low += (rnd() * 2 - 1 - low) * bright
    let mean = 0
    for (const v of line) mean += v / period
    for (let i = 0; i < period; i++) line[i] -= mean
    let p = 0
    put(out, at, 1.5, pan, vol, () => {
      const v = line[p]
      const q = (p + 1) % period
      line[p] = (v + line[q]) * 0.4975
      p = q
      return v
    })
  }
  const bass = (out, at, m, vol, beats) => {
    const f = N(m)
    put(out, at, beats, 0, vol, (t) => (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * f * 2 * t)) * Math.min(1, t / 0.012) * Math.exp(-t * 2.4))
  }
  const pad = (out, at, m, vol, seconds, pan) => {
    const f = N(m)
    put(out, at, seconds, pan, vol, (t) => (Math.sin(TAU * f * t) + Math.sin(TAU * f * 1.004 * t) * 0.8) * Math.sin(Math.min(1, t / seconds) * Math.PI) ** 0.7)
  }
  const shaker = (out, at, vol, pan) => {
    let prev = 0
    put(out, at, 0.07, pan, vol, (t) => {
      const w = rnd() * 2 - 1
      const v = w - prev // high-passed noise
      prev = w
      return v * Math.min(1, t / 0.006) * Math.exp(-t * 60)
    })
  }
  const kick = (out, at, vol) => put(out, at, 0.22, 0, vol, (t) => Math.sin(TAU * (48 * t + 62 * 0.05 * (1 - Math.exp(-t / 0.05)))) * Math.exp(-t * 17))
  const clap = (out, at, vol) => {
    let low = 0
    put(out, at, 0.12, 0.15, vol, (t) => {
      const w = rnd() * 2 - 1
      low += (w - low) * 0.35
      return (w - low) * Math.exp(-t * 38) * Math.min(1, t / 0.002)
    })
  }
  const bar = 8 * EIGHTH
  if (zone !== undefined) {
    // One zone's layer, or ('fight') the drums and driving bass of a fight.
    const out = layer()
    const voice = (kind, bright) => (at, m, vol, pan) => {
      const f = N(m)
      const v = {
        whistle: (t) => (Math.sin(TAU * f * t + Math.sin(TAU * 5.4 * t) * 0.25) + 0.1 * Math.sin(TAU * f * 2 * t)) * Math.min(1, t / 0.05) * Math.exp(-t * 3),
        flute: (t) => (Math.sin(TAU * f * t + Math.sin(TAU * 5 * t) * 0.18) + 0.22 * Math.sin(TAU * f * 3 * t) * bright) * Math.min(1, t / 0.07) * Math.exp(-t * 2.2),
        glass: (t) => (Math.sin(TAU * f * t) + 0.4 * bright * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 6)) * Math.min(1, t / 0.004) * Math.exp(-t * 2.6),
        toy: (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 4.02 * t) * Math.exp(-t * 16)) * Math.min(1, t / 0.002) * Math.exp(-t * 5),
        piano: (t) => (Math.sin(TAU * f * t) + 0.45 * Math.sin(TAU * f * 2 * t) + 0.2 * Math.sin(TAU * f * 3 * t)) * Math.min(1, t / 0.004) * Math.exp(-t * 3.4),
        wood: (t) => (Math.sin(TAU * f * t) + 0.35 * bright * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t * 28)) * Math.min(1, t / 0.002) * Math.exp(-t * 8),
      }[kind]
      if (v) put(out, at, 1.3, pan, vol, v)
      else pluck(out, at, m, vol, pan, bright)
    }
    if (zone === 'fight') {
      for (let b = 0; b < BARS; b++) {
        const t0 = b * bar
        const root = CHORDS[b][0] - 24
        for (let i = 0; i < 8; i++) {
          bass(out, t0 + i * EIGHTH, root + (i === 6 ? 7 : i === 7 ? 10 : 0), 0.24, 0.3)
          shaker(out, t0 + i * EIGHTH, 0.09, 0.3)
          if ([0, 3, 4, 6].includes(i)) kick(out, t0 + i * EIGHTH, 0.42)
        }
        clap(out, t0 + 2 * EIGHTH, 0.2)
        clap(out, t0 + 6 * EIGHTH, 0.2)
      }
    } else {
      const [kind, up, dense, bright] = ZONE[zone] ?? ZONE[1]
      const play = voice(kind, bright)
      for (let b = 0; b < BARS; b++) {
        const t0 = b * bar
        const ch = CHORDS[b]
        // Answers the tune in its rests.
        TUNE[b].forEach((m, i) => {
          if (!m && TUNE[b][(i + 7) % 8] && (i + b) % (dense > 0.7 ? 1 : 2) === 0) play(t0 + i * EIGHTH, ch[(i + b) % 3] + up, 0.13, i % 2 ? 0.45 : -0.45)
        })
        if (b % 2 === 0 || dense > 0.7) play(t0, ch[2] + up, 0.12, -0.2)
        pad(out, t0, ch[1] + (up > 12 ? 12 : 0), 0.035, bar * 1.1, 0.3)
      }
    }
    let peak = 0
    for (const ch of out) for (const v of ch) peak = Math.max(peak, Math.abs(v))
    for (const ch of out) for (let i = 0; i < len; i++) ch[i] *= 0.6 / peak
    return self.postMessage({ zone, layer: out }, [out[0].buffer, out[1].buffer])
  }
  for (let b = 0; b < BARS; b++) {
    const ch = CHORDS[b]
    const t0 = b * bar
    // Both layers share the harmony; the calm one breathes, the lively one dances.
    ch.forEach((m, i) => pad(calm, t0, m, 0.03, bar * 1.15, (i - 1) * 0.5))
    const arp = [ch[0], ch[2], ch[1] + 12, ch[2], ch[0] + 12, ch[2], ch[1] + 12, ch[2]]
    arp.forEach((m, i) => {
      if (i % 2 === 0 || b % 4 !== 3) pluck(calm, t0 + i * EIGHTH + (i % 2) * 0.012, m, 0.15 - (i % 2) * 0.04, i % 2 ? 0.35 : -0.35, 0.38)
      pluck(lively, t0 + i * EIGHTH + (i % 2) * 0.018, m + (i % 4 === 3 ? 12 : 0), 0.15 - (i % 2) * 0.03, i % 2 ? 0.45 : -0.45, 0.6)
    })
    bass(calm, t0, ch[0] - 12, 0.13, 1.6)
    for (const [i, m] of [[0, ch[0] - 12], [3, ch[0] - 12], [4, ch[2] - 12], [6, ch[0] - 12]]) bass(lively, t0 + i * EIGHTH, m, 0.17, 0.6)
    TUNE[b].forEach((m, i) => {
      if (!m) return
      marimba(lively, t0 + i * EIGHTH, m + 12, 0.2, 0.12)
      if (b >= 8) marimba(lively, t0 + i * EIGHTH, m + 7 - (([5, 9, 11].includes(m % 12)) ? 3 : 2), 0.06, -0.3)
      // The calm layer hums only every other phrase.
      if ((b % 8 < 4 || b > 11) && (i === 0 || i === 3 || i === 5)) marimba(calm, t0 + i * EIGHTH, m, 0.1, -0.15)
    })
    for (let i = 0; i < 8; i++) shaker(lively, t0 + i * EIGHTH + (i % 2) * 0.018, i % 2 ? 0.035 : 0.055, 0.3)
    kick(lively, t0, 0.3)
    kick(lively, t0 + 4 * EIGHTH, 0.26)
    if (b % 2) kick(lively, t0 + 7 * EIGHTH, 0.16)
    clap(lively, t0 + 2 * EIGHTH, 0.09)
    clap(lively, t0 + 6 * EIGHTH, 0.09)
  }
  for (const L of [calm, lively]) {
    let peak = 0
    for (const ch of L) for (const v of ch) peak = Math.max(peak, Math.abs(v))
    for (const ch of L) for (let i = 0; i < len; i++) ch[i] *= 0.7 / peak
  }
  self.postMessage({ calm, lively }, [calm[0].buffer, calm[1].buffer, lively[0].buffer, lively[1].buffer])
}
