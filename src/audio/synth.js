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
  // --- The journey ---
  dig: (c) => { const n = noise(31); return make(c, 0.5, (t) => n.soft(0.12) * env(t, 0.003, 0.09) * 2 + Math.sin(TAU * glide(t, 120, 45, 0.18)) * env(t, 0.003, 0.1) + (t > 0.14 ? n.soft(0.3) * env(t - 0.14, 0.01, 0.08) * 0.8 : 0)) },
  drums: (c) => { const n = noise(37); const at = [0, 0.58, 1.15, 1.44, 1.73, 2.02, 2.16, 2.31, 2.45, 2.6, 2.7, 2.81]; return make(c, 3.2, (t) => at.reduce((s, b, i) => { const u = t - b; return u > 0 && u < 0.5 ? s + (Math.sin(TAU * glide(u, 110 + i * 6, 52, 0.14)) * env(u, 0.003, 0.11) + n.soft(0.08) * env(u, 0.002, 0.04)) * (0.5 + i * 0.045) : s }, 0), 0.7) },
  through: (c) => make(c, 2.4, (t) => [N(60), N(64), N(67), N(72), N(76), N(84)].reduce((s, f, i) => s + bell(t, f, 0.8 - i * 0.05) * (1 - i * 0.1), 0)),
  newzone: (c) => make(c, 2.2, seq([N(67), N(72), N(76), N(79), N(84), N(88)], 0.11, (t, f) => bell(t, f, 0.5) + wood(t, f / 2, 0.3) * 0.7), 0.75),
  call: (c) => make(c, 0.9, seq([N(72), N(79), N(76)], 0.14, (t, f) => wood(t, f, 0.2) + bell(t, f, 0.2) * 0.5), 0.55),
  notice: (c) => make(c, 0.4, seq([N(64), N(70)], 0.09, (t, f) => tri(f * t) * env(t, 0.004, 0.09)), 0.55),
  warn: (c) => make(c, 0.7, (t) => tri(glide(t, 180, 420, 0.7)) * (0.5 + 0.5 * Math.sin(TAU * 11 * t)) * Math.min(1, t * 6) * (1 - t / 0.75), 0.4),
  slam: (c) => { const n = noise(41); return make(c, 0.55, (t) => Math.sin(TAU * glide(t, 130, 38, 0.2)) * env(t, 0.002, 0.13) + n.soft(0.1) * env(t, 0.002, 0.08) * 1.8) },
  whoosh: (c) => { const n = noise(43); return make(c, 0.45, (t) => n.soft(0.12 + 0.25 * Math.sin((t / 0.45) * Math.PI)) * Math.sin((t / 0.45) * Math.PI) ** 1.5, 0.55) },
  bite: (c) => { const n = noise(47); return make(c, 0.09, (t) => n.white() * env(t, 0.001, 0.008) + Math.sin(TAU * 520 * t) * env(t, 0.001, 0.015) * 0.7, 0.45) },
  hurt: (c) => { const n = noise(53); return make(c, 0.4, (t) => tri(glide(t, 330, 120, 0.2)) * env(t, 0.003, 0.09) + n.white() * env(t, 0.001, 0.014) * 0.6, 0.65) },
  ko: (c) => make(c, 1.3, seq([N(67), N(64), N(60), N(55)], 0.18, (t, f) => (tri(f * t) * 0.5 + Math.sin(TAU * f * t)) * env(t, 0.008, 0.16)), 0.6),
  beaten: (c) => make(c, 1.8, seq([N(60), N(67), N(72), N(76), N(79), N(84), N(91)], 0.08, (t, f) => bell(t, f, 0.4) + tri(f * t) * env(t, 0.004, 0.08) * 0.4)),
  mythic: (c) => make(c, 2.8, seq([N(72), N(79), N(84), N(88), N(91), N(96), N(100), N(103)], 0.13, (t, f) => bell(t, f, 0.6) + 0.5 * bell(t, f * 1.004, 0.6)), 0.7),
  craft: (c) => { const n = noise(59); return make(c, 0.9, (t) => [0, 0.13, 0.26, 0.39, 0.52, 0.66].reduce((s, b, i) => (t > b ? s + Math.sin(TAU * glide(t - b, 300 + i * 90, 620 + i * 120, 0.09)) * env(t - b, 0.004, 0.035) : s), 0) + n.soft(0.3) * 0.12 * Math.sin((t / 0.9) * Math.PI), 0.55) },
  cork: (c) => { const n = noise(61); return make(c, 0.3, (t) => Math.sin(TAU * glide(t, 900, 260, 0.04)) * env(t, 0.001, 0.03) + n.white() * env(t, 0.001, 0.02) * 0.5 + (t > 0.09 ? bell(t - 0.09, N(88), 0.09) * 0.5 : 0), 0.65) },
  gulpdrink: (c) => make(c, 0.9, (t) => [0, 0.2, 0.4].reduce((s, b, i) => (t > b ? s + Math.sin(TAU * glide(t - b, 200 + i * 40, 90 + i * 30, 0.1)) * env(t - b, 0.008, 0.05) : s), 0) + (t > 0.55 ? bell(t - 0.55, N(84), 0.14) * 0.5 : 0)),
  boing: (c) => make(c, 0.45, (t) => Math.sin(TAU * (glide(t, 190, 640, 0.2) + Math.sin(t * 60) * 0.12)) * env(t, 0.004, 0.13), 0.6),
  splash: (c) => { const n = noise(67); return make(c, 0.6, (t) => n.soft(0.5) * env(t, 0.01, 0.14) + Math.sin(TAU * glide(t, 700, 300, 0.2)) * env(t, 0.01, 0.05) * 0.4, 0.45) },
  choo: (c) => make(c, 0.8, seq([N(74), N(74)], 0.28, (t, f) => (Math.sin(TAU * f * t) + Math.sin(TAU * f * 1.26 * t) + Math.sin(TAU * f * 1.5 * t)) * env(t, 0.02, 0.1)), 0.45),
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
