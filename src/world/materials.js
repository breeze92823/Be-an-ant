// The shared scenery material and its shader extras. Everything static uses `worldMaterial` (one
// program, few draw calls):
//  - wind: vertices move by their `sway` attribute
//  - fine grain from one small texture, sampled in world space
//  - drifting cloud shadows
//  - whatever stands between the camera and the player dissolves (dithered), so nothing hides the ant
import { DataTexture, MeshLambertMaterial, RedFormat, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter, Vector3, Color } from 'three'
import { CLOUD_SHADOW, FADE, WIND } from '../config.js'
import { fbm } from '../textures.js'

export const uniforms = {
  uTime: { value: 0 },
  uWind: { value: WIND.sway },
  uNoise: { value: null },
  uFocus: { value: new Vector3() },
  uFade: { value: FADE.radius },
  uCloud: { value: CLOUD_SHADOW },
  uTint: { value: new Color('#ffffff') },
}

// Tileable noise, one byte per texel.
function makeNoise(size = 128) {
  const h = fbm(size, 4, 5, 77)
  let lo = Infinity
  let hi = -Infinity
  for (const v of h) {
    lo = Math.min(lo, v)
    hi = Math.max(hi, v)
  }
  const data = new Uint8Array(size * size)
  for (let i = 0; i < data.length; i++) data[i] = ((h[i] - lo) / (hi - lo)) * 255
  const t = new DataTexture(data, size, size, RedFormat)
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

// For other materials whose fragment shader knows vWorld (a carried cheese must not hide its ant either).
export const FADE_GLSL = { head: () => FRAG_HEAD, code: () => FADE_CODE }

const VERT_HEAD = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  varying vec3 vWorld;
`
const FRAG_HEAD = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uNoise;
  uniform vec3 uFocus;
  uniform float uFade;
  uniform float uCloud;
  varying vec3 vWorld;
  float dither4(vec2 p) {
    vec2 q = floor(mod(p, 4.0));
    float a = mod(q.x + q.y * 2.0, 4.0) * 4.0 + mod(q.x * 3.0 + q.y, 4.0);
    return (a + 0.5) / 16.0;
  }
`
const FADE_CODE = /* glsl */ `
  {
    vec3 toCam = cameraPosition - uFocus;
    float len = length(toCam);
    float along = dot(vWorld - uFocus, toCam) / (len * len);
    if (along > 0.12 && along < 1.1) {
      float off = length(vWorld - uFocus - toCam * along);
      if (smoothstep(uFade * 0.55, uFade * 1.15, off) < dither4(gl_FragCoord.xy)) discard;
    }
  }
`
const CLOUD_CODE = /* glsl */ `
  {
    float cloud = texture2D(uNoise, vWorld.xz * 0.0045 + vec2(uTime * 0.0035, uTime * 0.0018)).r;
    diffuseColor.rgb *= 1.0 - uCloud * smoothstep(0.5, 0.66, cloud);
  }
`

// Adds the extras to a built-in material. grain = 0..1 strength of the fine texture.
export function worldify(mat, { sway = false, grain = 0.22, fade = true, cloud = true, extraVertex = '', extraFragment = '', head = '' } = {}) {
  uniforms.uNoise.value ??= makeNoise()
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}${sway ? 'attribute float sway;' : ''}`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        ${extraVertex}
        #ifdef USE_INSTANCING
          vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #else
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
        #endif
        ${sway ? `
          float gust = sin(uTime * ${WIND.speed.toFixed(2)} + wp.x * 0.07 + wp.z * 0.05) + 0.4 * sin(uTime * ${(WIND.speed * 2.7).toFixed(2)} + wp.x * 0.23);
          vec3 push = vec3(gust, 0.0, gust * 0.6) * sway * uWind;
          transformed += push;
          wp.xyz += push;` : ''}
        vWorld = wp.xyz;`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}${head}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${fade ? FADE_CODE : ''}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${grain ? `diffuseColor.rgb *= ${(1 - grain / 2).toFixed(3)} + ${grain.toFixed(3)} * texture2D(uNoise, (vWorld.xz + vWorld.y * vec2(0.71, 0.37)) * 0.11).r + ${(grain * 0.5).toFixed(3)} * (texture2D(uNoise, (vWorld.xz + vWorld.y * vec2(0.4, 0.9)) * 0.43).r - 0.5);` : ''}
        ${cloud ? CLOUD_CODE : ''}
        ${extraFragment}`,
      )
  }
  mat.customProgramCacheKey = () => `world|${sway}|${grain}|${fade}|${cloud}|${extraVertex.length}|${extraFragment.length}`
  return mat
}

export const worldMaterial = worldify(new MeshLambertMaterial({ vertexColors: true }), { sway: true })
// Things beyond the fence: never in the way, no cloud shadows, no wind.
export const farMaterial = worldify(new MeshLambertMaterial({ vertexColors: true }), { fade: false, cloud: false, grain: 0.14 })
