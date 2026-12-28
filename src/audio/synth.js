// Pre-rendered sound effects: every one is a short mono buffer computed once at load.
const TAU = Math.PI * 2
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d))
const tri = (p) => 2 * Math.abs(2 * (p - Math.floor(p + 0.5))) - 1

function make(ctx, seconds, fn, gain = 0.8) {
  const n = Math.ceil(seconds * ctx.sampleRate)
  const buf = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = buf.getChannelData(0)
  let peak = 0
  for (let i = 0; i < n; i++) {
    const v = fn(i / ctx.sampleRate, i)
    d[i] = v
    const a = Math.abs(v)
    if (a > peak) peak = a
  }
  const k = peak ? gain / peak : 0
  const fade = Math.min(n, Math.round(ctx.sampleRate * 0.012))
  for (let i = 0; i < n; i++) d[i] *= k * (i > n - fade ? (n - i) / fade : 1)
  return buf
}
function noise(seed = 1) {
  let s = seed * 16807
  let low = 0
  return {
    white: () => {
      s = (s * 48271) % 2147483647
      return (s / 2147483647) * 2 - 1
    },
    // One-pole low-passed noise, k = 0..1 (small = dull)
    soft(k) {
      low += (this.white() - low) * k
      return low
    },
  }
}
// A wooden marimba note.
const wood = (t, f, d = 0.22) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 3.93 * t) * Math.exp(-t * 28) + 0.12 * Math.sin(TAU * f * 9.2 * t) * Math.exp(-t * 60)) * env(t, 0.002, d)
const bell = (t, f, d = 0.5) => (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2.01 * t) * Math.exp(-t * 5) + 0.2 * Math.sin(TAU * f * 3.02 * t) * Math.exp(-t * 9)) * env(t, 0.003, d)
const seq = (notes, gap, voice) => (t) => notes.reduce((s, f, i) => (t >= i * gap ? s + voice(t - i * gap, f) : s), 0)
// Phase of a pitch that glides from f0 to f1 over d seconds.
const glide = (t, f0, f1, d) => (t < d ? f0 * t + ((f1 - f0) * t * t) / (2 * d) : f0 * d + ((f1 - f0) * d) / 2 + f1 * (t - d))
const N = (m) => 440 * 2 ** ((m - 69) / 12)

export const RECIPES = {
  step: (c) => { const n = noise(3); return make(c, 0.06, (t) => n.soft(0.28) * env(t, 0.002, 0.014) + Math.sin(TAU * 170 * t) * env(t, 0.002, 0.012) * 0.3, 0.5) },
  thud: (c) => { const n = noise(5); return make(c, 0.28, (t) => Math.sin(TAU * glide(t, 130, 52, 0.12)) * env(t, 0.003, 0.07) + n.soft(0.08) * env(t, 0.002, 0.05) * 1.4) },
  land: (c) => { const n = noise(7); return make(c, 0.2, (t) => Math.sin(TAU * glide(t, 190, 80, 0.08)) * env(t, 0.002, 0.045) + n.soft(0.2) * env(t, 0.002, 0.04) * 0.8, 0.6) },
  jump: (c) => make(c, 0.2, (t) => Math.sin(TAU * glide(t, 280, 620, 0.13)) * env(t, 0.012, 0.055), 0.5),
  pop: (c) => { const n = noise(9); return make(c, 0.24, (t) => Math.sin(TAU * glide(t, 240, 860, 0.07)) * env(t, 0.002, 0.05) + n.white() * env(t, 0.001, 0.006) * 0.4 + (t > 0.05 ? Math.sin(TAU * 990 * t) * env(t - 0.05, 0.002, 0.05) * 0.3 : 0)) },
  strain: (c) => { const n = noise(11); return make(c, 0.3, (t) => tri(glide(t, 92, 122, 0.3)) * (0.6 + 0.4 * Math.sin(TAU * 23 * t)) * Math.sin(Math.min(1, t / 0.3) * Math.PI) + n.soft(0.1) * 0.5 * Math.sin((t / 0.3) * Math.PI), 0.4) },
  no: (c) => make(c, 0.34, seq([N(58), N(54)], 0.13, (t, f) => (Math.sin(TAU * f * t) + 0.3 * tri(f * t)) * env(t, 0.006, 0.07)), 0.6),
  drop: (c) => { const n = noise(13); return make(c, 0.3, (t) => Math.sin(TAU * glide(t, 420, 110, 0.13)) * env(t, 0.004, 0.06) + (t > 0.11 ? n.soft(0.14) * env(t - 0.11, 0.002, 0.045) * 1.6 : 0), 0.6) },
  gulp: (c) => make(c, 0.42, (t) => Math.sin(TAU * glide(t, 210, 95, 0.12)) * env(t, 0.006, 0.05) + (t > 0.13 ? Math.sin(TAU * glide(t - 0.13, 120, 330, 0.12)) * env(t - 0.13, 0.01, 0.07) : 0)),
  coin: (c) => make(c, 0.3, seq([N(84), N(91)], 0.045, (t, f) => bell(t, f, 0.07)), 0.45),
  crack: (c) => { const n = noise(17); return make(c, 0.16, (t) => [0, 0.03, 0.075].reduce((s, o) => (t > o ? s + n.white() * env(t - o, 0.0005, 0.007) : s), 0), 0.5) },
  hatch: (c) => { const n = noise(19); return make(c, 0.75, (t) => n.white() * env(t, 0.001, 0.02) * 0.6 + seq([N(72), N(76), N(79), N(84)], 0.075, (u, f) => bell(u, f, 0.13))(t)) },
  level: (c) => make(c, 1.9, seq([N(60), N(64), N(67), N(72), N(76), N(79), N(84)], 0.095, (t, f) => bell(t, f, 0.42) + wood(t, f / 2, 0.3) * 0.6)),
  quest: (c) => make(c, 1, seq([N(74), N(78), N(81), N(86)], 0.1, (t, f) => wood(t, f, 0.2) + bell(t, f, 0.18) * 0.5), 0.7),
  buy: (c) => make(c, 0.6, seq([N(79), N(83), N(86)], 0.07, (t, f) => bell(t, f, 0.16)), 0.6),
  rare: (c) => make(c, 1.3, seq([N(76), N(83), N(81), N(88)], 0.14, (t, f) => bell(t, f, 0.3) + 0.4 * bell(t, f * 1.005, 0.3)), 0.65),
  golden: (c) => make(c, 1.8, seq([N(81), N(85), N(88), N(93), N(88), N(93), N(97)], 0.09, (t, f) => bell(t, f, 0.36) * (0.8 + 0.2 * Math.sin(TAU * 7 * t))), 0.6),
  treat: (c) => make(c, 1.5, seq([N(60), N(60), N(67), N(72)], 0.17, (t, f) => (tri(f * t) * 0.6 + Math.sin(TAU * f * 2 * t) * 0.4) * env(t, 0.012, 0.17)), 0.6),
  secret: (c) => make(c, 1.5, seq([N(67), N(66), N(63), N(57), N(56), N(64), N(68), N(72)], 0.09, (t, f) => bell(t, f * 2, 0.2)), 0.55),
  open: (c) => make(c, 0.16, (t) => Math.sin(TAU * glide(t, 420, 700, 0.08)) * env(t, 0.004, 0.03), 0.35),
  close: (c) => make(c, 0.16, (t) => Math.sin(TAU * glide(t, 620, 380, 0.08)) * env(t, 0.004, 0.03), 0.35),
  click: (c) => make(c, 0.08, (t) => wood(t, 880, 0.02), 0.35),
  tick: (c) => make(c, 0.05, (t) => wood(t, 1500, 0.009), 0.35),
  land2: (c) => { const n = noise(23); return make(c, 0.9, (t) => Math.sin(TAU * glide(t, 95, 34, 0.35)) * env(t, 0.004, 0.2) + n.soft(0.06) * env(t, 0.003, 0.18) * 2) },
  // One loop of tiny feet: every marching colony together makes just this sound.
  march: (c) => {
    const n = noise(29)
    const beats = [0, 0.055, 0.12, 0.165, 0.25, 0.305, 0.37, 0.42]
    const level = [1, 0.5, 0.7, 0.4, 0.95, 0.45, 0.75, 0.5]
    const buf = make(c, 0.5, (t) => {
      const x = n.soft(0.35)
      return beats.reduce((s, b, i) => {
        const u = t - b
        return u > 0 && u < 0.05 ? s + (x * 1.4 + Math.sin(TAU * (210 + i * 17) * u) * 0.4) * env(u, 0.002, 0.009) * level[i] : s
      }, 0)
    }, 0.5)
    return buf
  },
}
