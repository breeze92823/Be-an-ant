// Special ants: one shared body with swappable parts. Every part is in one geometry, tagged with its slot and
// variant; the shader folds away what an ant does not wear, so all of them on screen are one draw call.
import { BufferAttribute, Color, MeshLambertMaterial } from 'three'
import { ANTS } from '../game/data.js'
import { at, block, cyl, lathe, merge, paint, shade, smooth, sphere, withDetail, blade } from '../world/geo.js'
import { GAIT_GLSL } from './materials.js'

const TAU = Math.PI * 2
const B = (w, h, d, x = 0, y = 0, z = 0, r = null, b = 0.05) => at(withDetail(0.5, () => block(w, h, d, b)), x, y, z, r)
const S = (r, x, y, z, k = 1, w = 8, h = 6) => at(smooth(sphere(r, w, h)), x, y, z, null, k)
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i))

// tint: 1 = body, 2 = second colour, 3 = accent, 4 = eyes, 5 = the light in the eyes, 6 = cheeks.
// slot 0 = everybody; 1 abdomen, 2 antennae, 3 back, 4 head.
function parts() {
  const out = []
  const add = (slot, variant, tint, geo, leg = null) => out.push({ geo, slot, variant, tint, leg })
  add(0, 0, 1, B(0.72, 0.6, 0.85, 0, 0.74, 0.05))
  add(0, 0, 1, B(1.02, 0.86, 0.8, 0, 1.12, 0.82))
  for (const s of [-1, 1]) {
    add(0, 0, 4, B(0.2, 0.3, 0.06, s * 0.26, 1.2, 1.23))
    add(0, 0, 5, B(0.09, 0.1, 0.04, s * 0.26 - 0.03, 1.28, 1.27))
    add(0, 0, 6, B(0.17, 0.08, 0.05, s * 0.4, 0.98, 1.23))
    add(0, 0, 1, B(0.17, 0.12, 0.2, s * 0.16, 0.72, 1.22))
    for (const [row, z] of [[0, 0.32], [1, 0], [2, -0.32]]) {
      const phase = (row + (s > 0 ? 1 : 0)) % 2 ? Math.PI : 0
      add(0, 0, 1, merge([B(0.55, 0.15, 0.17, s * 0.6, 0.8, z * 1.25, [0, 0, s * 0.35]), B(0.16, 0.8, 0.16, s * 0.92, 0.42, z * 1.7)]), [s * 0.32, z, s, phase + 10])
    }
  }
  // Abdomens: round, banded, big pot, pointed.
  add(1, 0, 2, B(0.92, 0.8, 1.05, 0, 0.92, -0.95))
  add(1, 1, 2, B(0.95, 0.85, 0.42, 0, 0.92, -0.62))
  add(1, 1, 1, B(0.9, 0.78, 0.32, 0, 0.92, -0.98))
  add(1, 1, 2, B(0.72, 0.62, 0.36, 0, 0.92, -1.3))
  add(1, 2, 2, B(1.3, 1.18, 1.25, 0, 1.1, -1.08, null, 0.2))
  add(1, 2, 3, B(0.42, 0.08, 0.5, 0.2, 1.71, -1))
  add(1, 3, 2, B(0.86, 0.76, 0.6, 0, 0.9, -0.72))
  add(1, 3, 3, B(0.56, 0.5, 0.45, 0, 0.98, -1.2))
  add(1, 3, 2, at(lathe([[0, 0.62], [0.2, 0], [0, 0]], 5), 0, 1.02, -1.38, [-1.75, 0, 0]))
  // Antennae: tipped, bent, feathers.
  for (const s of [-1, 1]) {
    add(2, 0, 1, B(0.09, 0.55, 0.09, s * 0.36, 1.78, 0.95, [0.25, 0, -s * 0.35]))
    add(2, 0, 3, B(0.23, 0.23, 0.23, s * 0.48, 2.1, 1.02))
    add(2, 1, 1, B(0.09, 0.42, 0.09, s * 0.32, 1.72, 0.9, [0, 0, -s * 0.25]))
    add(2, 1, 1, B(0.09, 0.09, 0.45, s * 0.37, 1.94, 1.08))
    add(2, 2, 3, at(blade(0.85, (t) => 0.14 * Math.sin(Math.min(1, 0.1 + t) * Math.PI) + 0.02, 0.3, 0.04, 4), s * 0.3, 1.5, 0.8, [0.1, s * 0.6, 0]))
  }
  // Backs: nothing, shell, wings, spikes.
  add(3, 1, 2, at(S(0.56, 0, 0, 0, [1, 0.62, 1.05], 10, 6), 0, 1.02, 0))
  add(3, 1, 3, ring(4, (a) => S(0.1, Math.cos(a + 0.6) * 0.32, 1.27, Math.sin(a + 0.6) * 0.32, [1, 0.5, 1], 6, 4)))
  for (const s of [-1, 1]) add(3, 2, 3, at(at(blade(1.5, (t) => 0.38 * Math.sin(Math.min(1, 0.12 + t * 0.82) * Math.PI) + 0.02, 0.05, 0.03, 4), 0, 0, 0, [Math.PI / 2, 0, 0]), s * 0.16, 1.1, 0.05, [0.42, s * 2.25, 0]))
  add(3, 3, 3, [0.28, 0, -0.28].map((z, i) => at(lathe([[0, 0.55 - i * 0.05], [0.16, 0], [0, 0]], 4), 0, 1, z, [-0.25, 0.78, 0])))
  // Heads: bare, hat, blossom, crown.
  add(4, 1, 2, merge([at(cyl(0.62, 0.62, 0.09, 10), 0, 1.6, 0.8), at(cyl(0.38, 0.42, 0.42, 10), 0, 1.83, 0.8)]))
  add(4, 1, 3, at(cyl(0.44, 0.44, 0.12, 10), 0, 1.7, 0.8))
  add(4, 2, 2, ring(6, (a) => S(0.2, Math.cos(a) * 0.29, 1.66, 0.8 + Math.sin(a) * 0.29, [1, 0.5, 1], 7, 4)))
  add(4, 2, 3, S(0.18, 0, 1.72, 0.8, [1, 0.7, 1], 7, 5))
  add(4, 3, 3, merge([at(cyl(0.42, 0.38, 0.2, 10, 1, true), 0, 1.66, 0.8), ...ring(5, (a) => at(lathe([[0, 0.34], [0.12, 0], [0, 0]], 4), Math.cos(a) * 0.36, 1.74, 0.8 + Math.sin(a) * 0.36))]))
  return out
}
export function buildSpecial() {
  const list = parts().flatMap((p) => (Array.isArray(p.geo) ? p.geo.map((geo) => ({ ...p, geo })) : [p]))
  const n = list.reduce((a, p) => a + p.geo.attributes.position.count, 0)
  const part = new Float32Array(n * 3) // slot, variant, tint
  const leg = new Float32Array(n * 4)
  let o = 0
  for (const p of list) {
    paint(p.geo, '#ffffff')
    for (let i = 0; i < p.geo.attributes.position.count; i++, o++) {
      part.set([p.slot, p.variant, p.tint], o * 3)
      if (p.leg) leg.set(p.leg, o * 4)
    }
  }
  const g = shade(merge(list.map((p) => p.geo)), (x, y, z, nx, ny) => 0.7 + 0.3 * (0.5 + 0.5 * ny))
  g.deleteAttribute('sway')
  g.setAttribute('part', new BufferAttribute(part, 3))
  g.setAttribute('leg', new BufferAttribute(leg, 4))
  return g
}
// Per instance: wears = [abdomen, antennae, back, head], cA, cB, cC, glow in anim2.x, hop in anim2.y.
export function specialMaterial() {
  const m = new MeshLambertMaterial({ vertexColors: true, side: 2 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 part;\nattribute vec4 wears;\nattribute vec3 cA;\nattribute vec3 cB;\nattribute vec3 cC;\nattribute vec2 anim2;\nvarying vec3 vTone;\nvarying float vGlow;\n${GAIT_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float worn = part.x < 0.5 ? part.y : part.x < 1.5 ? wears.x : part.x < 2.5 ? wears.y : part.x < 3.5 ? wears.z : wears.w;
        vTone = part.z < 1.5 ? cA : part.z < 2.5 ? cB : part.z < 3.5 ? cC : part.z < 4.5 ? vec3(0.01, 0.008, 0.015) : part.z < 5.5 ? vec3(1.0) : vec3(1.0, 0.36, 0.6);
        vGlow = anim2.x * (part.z > 1.5 && part.z < 3.5 ? 1.0 : 0.15);
        walk(transformed);
        if (part.x > 2.5 && part.x < 3.5 && part.y > 1.5 && part.y < 2.5) transformed.y += abs(transformed.x) * sin(anim2.y * 24.0) * 0.4;
        if (abs(worn - part.y) > 0.5) transformed = vec3(0.0);`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTone;\nvarying float vGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTone;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vTone * vGlow * 0.85;')
  }
  m.customProgramCacheKey = () => 'special'
  return m
}
const looks = {}
// The look of a kind as numbers for the instance buffers.
export function lookOf(kind) {
  return (looks[kind] ??= (() => {
    const a = ANTS[kind]
    const [ca, cb, cc] = a.colors.map((c) => new Color(c))
    return { wears: a.parts, a: ca, b: cb, c: cc, glow: a.glow, size: { common: 0.92, rare: 0.98, epic: 1.08, legendary: 1.2, mythic: 1.32 }[a.tier] }
  })())
}
// One kind as an ordinary painted geometry (for its picture).
export function specialStill(kind) {
  const g = buildSpecial()
  const look = lookOf(kind)
  const part = g.attributes.part
  const pos = g.attributes.position
  const col = g.attributes.color
  const c = new Color()
  for (let i = 0; i < pos.count; i++) {
    const [slot, variant, tint] = [part.getX(i), part.getY(i), part.getZ(i)]
    if (slot && look.wears[slot - 1] !== variant) {
      pos.setXYZ(i, 0, 1, 0)
      continue
    }
    if (tint < 4) c.copy(tint < 2 ? look.a : tint < 3 ? look.b : look.c)
    else c.set(['#17131c', '#ffffff', '#ff8ac0'][tint - 4])
    col.setXYZ(i, col.getX(i) * c.r, col.getY(i) * c.g, col.getZ(i) * c.b)
  }
  return g
}
