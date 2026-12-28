// Food material: glossy vertex colours; `gold` per instance turns a piece into glowing golden food.
import { MeshStandardMaterial } from 'three'
import { FADE_GLSL, uniforms } from '../world/materials.js'

export function foodMaterial({ instanced = true } = {}) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })
  if (!instanced) return m
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float gold;\nvarying float vGold;\nvarying vec3 vWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGold = gold;\nvWorld = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FADE_GLSL.head()}\nvarying float vGold;`)
      
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FADE_GLSL.code()}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.35, 0.5, 0.15));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.5, 0.2, 0.0), vec3(1.0, 0.6, 0.06), smoothstep(0.05, 0.55, lum)), vGold);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.22, vGold);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float band = smoothstep(0.86, 1.0, sin((vWorld.x + vWorld.y * 1.6 + vWorld.z) * 1.1 - uTime * 3.2));
        totalEmissiveRadiance += vGold * (vec3(0.22, 0.1, 0.0) + vec3(1.1, 0.8, 0.3) * band);`)
  }
  return m
}
