// Ant materials. `tint` per vertex: 1 = the body colour, 2..4 = the banded gaster, 0 = the head's texture.
import { Color, MeshLambertMaterial, MeshStandardMaterial } from 'three'
import { COSMETICS } from '../game/data.js'
import { uniforms } from '../world/materials.js'

export function bodyColors(id) {
  const item = COSMETICS.body.items[id] ?? COSMETICS.body.items.midnight
  const a = new Color(item.color)
  return { a, b: item.color2 ? new Color(item.color2) : a.clone().multiplyScalar(0.62), shine: item.shine ?? 0, id }
}

const BAND = 'mix(uA, uB, step(1.9, vTint) * smoothstep(0.55, 0.72, sin((vTint - 3.0) * 9.0 + 1.2)))'

// Leg animation shared by every instanced ant. anim = (gait phase, 0..1 how much it walks).
export const GAIT_GLSL = /* glsl */ `
  attribute vec4 leg;
  attribute vec2 anim;
  void walk(inout vec3 p) {
    if (leg.w > 5.0) {
      float ph = anim.x + leg.w - 10.0;
      float swing = sin(ph) * 0.42 * anim.y;
      float lift = max(0.0, cos(ph)) * 0.34 * anim.y;
      vec2 d = p.xz - leg.xy;
      float reach = clamp(length(d) / 1.1, 0.0, 1.0);
      float c = cos(swing), s = sin(swing);
      p.xz = leg.xy + vec2(d.x * c - d.y * s * leg.z, d.y * c + d.x * s * leg.z);
      p.y += lift * reach * reach;
    } else {
      p.y += abs(sin(anim.x)) * 0.07 * anim.y;
    }
  }
`

// Players: one skinned body in the player's colours.
export function heroMaterial(colors) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 })
  m.userData = { uA: { value: colors.a.clone() }, uB: { value: colors.b.clone() }, uShine: { value: colors.shine } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData, { uTime: uniforms.uTime })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tint;\nvarying float vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTint;\nuniform vec3 uA;\nuniform vec3 uB;\nuniform float uShine;\nuniform float uTime;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= ${BAND};`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.16, uShine);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uA * uShine * (0.12 + 0.5 * pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5));')
  }
  return m
}
export function setHeroColors(m, colors) {
  m.userData.uA.value.copy(colors.a)
  m.userData.uB.value.copy(colors.b)
  m.userData.uShine.value = colors.shine
}

// Colony ants of one look: body colours as uniforms, the head from the look's texture.
export function followerMaterial(texture) {
  const m = new MeshLambertMaterial({ map: texture, vertexColors: true, alphaTest: 0.35 })
  m.userData = { uA: { value: new Color() }, uB: { value: new Color() }, uShine: { value: 0 } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float tint;\nvarying float vTint;\n${GAIT_GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint;\nwalk(transformed);')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTint;\nuniform vec3 uA;\nuniform vec3 uB;\nuniform float uShine;')
      .replace('#include <color_fragment>', `#include <color_fragment>\nif (vTint > 0.5) diffuseColor.rgb *= ${BAND};`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vTint > 0.5) totalEmissiveRadiance += uA * uShine * 0.3;')
  }
  m.customProgramCacheKey = () => 'follower'
  return m
}

// Every far ant of every player in one draw: colours per instance.
export function farMaterial() {
  const m = new MeshLambertMaterial({ vertexColors: true })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float tint;\nattribute vec3 cBody;\nattribute vec3 cSkin;\nattribute vec3 cHair;\nvarying vec3 vPart;\n${GAIT_GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = tint < 1.5 ? cBody : (tint < 2.5 ? cSkin : cHair);\nwalk(transformed);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPart;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPart;')
  }
  return m
}
