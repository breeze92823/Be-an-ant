import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  Mesh,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { FOG, LIGHT, TIME_OF_DAY } from './config.js'
import { mulberry32 } from './textures.js'

// All scene lighting, blended between the moods of TIME_OF_DAY:
//  - a gradient sky shader with a sun/moon disc and glow
//  - image-based lighting: the sky is baked into a PMREM environment map, so
//    every PBR material picks up matching ambient light and reflections
//    (re-baked as the mood changes)
//  - a hemisphere fill + one shadow-casting directional sun whose shadow box
//    follows the player (full shadow resolution over a small area)
//  - distance fog in the horizon colour, stars at night, and tone-mapping
//    exposure, all following the same blend
//  - live event looks (sky, fog, light) on top.
const SKY_RADIUS = 500

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const skyFragment = /* glsl */ `
  uniform vec3 top;
  uniform vec3 bottom;
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  varying vec3 vDir;
  void main() {
    float h = vDir.y;
    vec3 col = mix(bottom, top, smoothstep(-0.05, 0.55, h));
    float d = max(dot(normalize(vDir), sunDir), 0.0);
    col += sunColor * (pow(d, 900.0) * 6.0 + pow(d, 24.0) * 0.25); // disc + halo
    col = mix(col, bottom * 0.85, smoothstep(0.0, -0.25, h));      // darker below the horizon
    gl_FragColor = vec4(col, 1.0);
  }`

function sunDirection(elevationDeg, azimuthDeg, out) {
  const el = (elevationDeg * Math.PI) / 180
  const az = (azimuthDeg * Math.PI) / 180
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize()
}

function makeStars(count = 1400) {
  const rand = mulberry32(7)
  const pos = []
  for (let i = 0; i < count; i++) {
    const u = rand() * Math.PI * 2
    const v = Math.acos(rand() * 0.95) // upper hemisphere only
    const r = SKY_RADIUS * 0.9
    pos.push(Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r, Math.sin(v) * Math.sin(u) * r)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  const mat = new PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: AdditiveBlending })
  const stars = new Points(geo, mat)
  stars.renderOrder = -1
  return stars
}

export function createLighting(scene, renderer, preset) {
  let D = TIME_OF_DAY.day // blending from ...
  let N = TIME_OF_DAY.day // ... to

  // --- Sky + stars ---
  const skyMaterial = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new Color(D.zenith) },
      bottom: { value: new Color(D.horizon) },
      sunDir: { value: new Vector3(0, 1, 0) },
      sunColor: { value: new Color(D.sunColor) },
    },
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
  })
  const sky = new Mesh(new SphereGeometry(SKY_RADIUS, 48, 24), skyMaterial)
  sky.renderOrder = -2
  sky.frustumCulled = false
  const stars = makeStars()
  scene.add(sky, stars)

  scene.fog = new Fog(D.horizon, FOG.near, FOG.far)

  // --- Lights ---
  const hemi = new HemisphereLight(D.hemiSky, D.hemiGround, D.hemiIntensity)
  const sun = new DirectionalLight(D.sunColor, D.sunIntensity)
  sun.castShadow = preset.shadows
  sun.shadow.mapSize.set(preset.shadowMap, preset.shadowMap)
  const r = LIGHT.shadowRange
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 190 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.06
  scene.add(hemi, sun, sun.target)

  // --- Image-based lighting: bake the sky into an environment map ---
  const pmrem = new PMREMGenerator(renderer)
  const envScene = new Scene()
  envScene.add(new Mesh(sky.geometry, skyMaterial))
  let envTarget = null
  let bakedAt = -1
  function bakeEnvironment(night) {
    const next = pmrem.fromScene(envScene, 0, 1, SKY_RADIUS * 2)
    envTarget?.dispose()
    envTarget = next
    scene.environment = next.texture
    bakedAt = night
  }

  // --- Day/night blend ---
  let knobs = {}
  let zone = 'day'
  const moodNow = () => (zone === 'day' ? TIME_OF_DAY[knobs.timeOfDay] ?? TIME_OF_DAY.day : TIME_OF_DAY[zone] ?? TIME_OF_DAY.day)
  let night = 0 // 0..1 of the way from D to N
  let target = 0
  const dir = new Vector3()
  const tmpA = new Vector3()
  const tmpB = new Vector3()
  const c = new Color()
  const lerp = (a, b, t) => a + (b - a) * t
  const mix = (key, out) => out.set(D[key]).lerp(c.set(N[key]), night)

  function apply() {
    const t = night
    mix('zenith', skyMaterial.uniforms.top.value)
    mix('horizon', skyMaterial.uniforms.bottom.value)
    mix('sunColor', skyMaterial.uniforms.sunColor.value)
    mix('horizon', scene.fog.color)
    mix('sunColor', sun.color)
    mix('hemiSky', hemi.color)
    mix('hemiGround', hemi.groundColor)
    sun.intensity = lerp(D.sunIntensity, N.sunIntensity, t)
    hemi.intensity = lerp(D.hemiIntensity, N.hemiIntensity, t)
    scene.environmentIntensity = lerp(D.envIntensity, N.envIntensity, t)
    renderer.toneMappingExposure = lerp(D.exposure, N.exposure, t)
    stars.material.opacity = lerp(D.stars, N.stars, t)
    // Sun and moon are different directions: slerp-ish via normalised lerp of the two.
    sunDirection(D.sunElevation, D.sunAzimuth, tmpA)
    sunDirection(N.sunElevation, N.sunAzimuth, tmpB)
    dir.lerpVectors(tmpA, tmpB, t).normalize()
    skyMaterial.uniforms.sunDir.value.copy(dir)
    // Live event looks (Bloxity knobs) sit on top of the mood.
    if (knobs.skyColor) skyMaterial.uniforms.top.value.lerp(c.set(knobs.skyColor), 0.8)
    if (knobs.skyColor) skyMaterial.uniforms.bottom.value.lerp(c.set(knobs.skyColor), 0.3)
    if (knobs.fogColor) scene.fog.color.lerp(c.set(knobs.fogColor), 0.85)
    const dense = 1 + (knobs.fogDensity ?? 0) * 4
    scene.fog.near = (N.fog?.[0] ?? FOG.near) / dense
    scene.fog.far = (N.fog?.[1] ?? FOG.far) / dense
    if (knobs.lightTint) sun.color.lerp(c.set(knobs.lightTint), 0.7)
    sun.intensity *= knobs.lightIntensity ?? 1
    hemi.intensity *= 0.7 + 0.3 * (knobs.lightIntensity ?? 1) // dark events stay playable
  }

  apply()
  bakeEnvironment(0)

  const snap = new Vector3()
  return {
    sun,
    // The light of a zone. An event's time of day only changes the outdoor zones.
    setZone(name) {
      zone = name
      D = N = moodNow()
      night = target = 0
      apply()
      bakeEnvironment(0)
    },
    // Event looks { skyColor, fogColor, fogDensity, lightTint, lightIntensity, timeOfDay }.
    setKnobs(next) {
      knobs = next
      const mood = moodNow()
      if (mood !== N) {
        D = N
        N = mood
        night = 0
        target = 1
      }
      apply()
      bakeEnvironment(night)
    },
    setShadows(next) {
      sun.castShadow = next.shadows
      if (sun.shadow.mapSize.x !== next.shadowMap) {
        sun.shadow.mapSize.set(next.shadowMap, next.shadowMap)
        sun.shadow.map?.dispose()
        sun.shadow.map = null
      }
    },
    // Every frame: the sky and the sun's shadow box follow the player (moved in whole shadow texels, so
    // shadow edges do not crawl).
    update(dt, focus) {
      if (night !== target) {
        const stepAmount = dt / TIME_OF_DAY.transition
        night = target > night ? Math.min(target, night + stepAmount) : Math.max(target, night - stepAmount)
        apply()
        if (Math.abs(night - bakedAt) > 0.08 || night === target) bakeEnvironment(night)
      }
      sky.position.set(focus.x, 0, focus.z)
      stars.position.copy(sky.position)
      const texel = (LIGHT.shadowRange * 2) / sun.shadow.mapSize.x * 4
      snap.set(Math.round(focus.x / texel) * texel, 0, Math.round(focus.z / texel) * texel)
      sun.position.copy(dir).multiplyScalar(90).add(snap)
      sun.target.position.copy(snap)
      sun.target.updateMatrixWorld()
    },
  }
}
