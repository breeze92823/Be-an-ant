// Every tunable constant of the client lives here. The numbers the game rules run on (food, costs, levels,
// quests, areas) are in game/data.js, because the server uses them too.
import { AREAS, START_AREA } from './game/data.js'

// --- Identity -------------------------------------------------------------
export const GAME_SLUG = 'be-an-ant' // slug registered on bloxity.io
export const GAME_TITLE = 'Be an Ant'
export const ROOM_NAME = 'garden' // the Colyseus room

// Forces the Bloxity SDK and avatar CDN to be treated as unavailable (see .env.example).
export const DEV_MODE = import.meta.env.VITE_DEV_MODE === 'true'
// Dev only: a local game server, e.g. ws://localhost:2567 ('' = play offline when there is no SDK).
export const DEV_SERVER = import.meta.env.DEV ? import.meta.env.VITE_SERVER || new URLSearchParams(location.search).get('server') || '' : ''

export const AREA = AREAS[START_AREA]

// --- Physics (physics.js, player.js) ------------------------------------------
export const PHYSICS = {
  gravity: -30, // m/s^2
  fixedStep: 1 / 60, // s per physics tick; rendering interpolates between ticks
  maxSubSteps: 5, // a long frame never runs more ticks than this
  accel: 85, // m/s^2 toward the target velocity on the ground
  airAccel: 34, // m/s^2 steering while airborne
  decel: 75, // m/s^2 when no key is held
  turnSpeed: 13, // rad/s the body turns toward its heading
  jumpSpeed: 12.5, // m/s
  coyoteTime: 0.1, // s after leaving a ledge a jump still counts
  jumpBuffer: 0.14, // s a jump pressed before landing is remembered
  stepHeight: 0.6, // m autostep
  maxSlope: 55, // degrees the player can walk up
  snapToGround: 0.5, // m the controller stays glued to downward steps and slopes
  killY: -8, // sank this far: back to the plot
}
export const PLAYER_DIMS = { radius: 0.8, height: 1.9 } // capsule the character controller moves

// --- Look ------------------------------------------------------------------
export const RENDER = { exposure: 1.0 }
export const FOG = { near: 130, far: 520 }
const mood = (zenith, horizon, sunColor, sunIntensity, sunElevation, sunAzimuth, hemiSky, hemiGround, hemiIntensity, fog) => ({ zenith, horizon, sunColor, sunIntensity, sunElevation, sunAzimuth, hemiSky, hemiGround, hemiIntensity, envIntensity: 0.35, stars: 0, exposure: 1, fog })
// The moods lighting.js blends between (the timeOfDay event knob).
export const TIME_OF_DAY = {
  transition: 4, // s to blend day <-> night
  day: {
    zenith: '#1f8ff5',
    horizon: '#b9ecff',
    sunColor: '#fff0cf',
    sunIntensity: 2.9,
    sunElevation: 52, // degrees above the horizon
    sunAzimuth: 32, // degrees, 0 = from +Z
    hemiSky: '#d6efff',
    hemiGround: '#9ec46a',
    hemiIntensity: 1.55,
    envIntensity: 0.4,
    stars: 0,
    exposure: 1.0,
  },
  sunset: {
    zenith: '#5a6fd0',
    horizon: '#ffb27a',
    sunColor: '#ffb066',
    sunIntensity: 2.6,
    sunElevation: 24,
    sunAzimuth: 58,
    hemiSky: '#ffd0b0',
    hemiGround: '#a8a05a',
    hemiIntensity: 1.35,
    envIntensity: 0.4,
    stars: 0.12,
    exposure: 1.02,
  },
  // --- The zones beyond the yard (setZone in lighting.js) ---
  pond: mood('#3fa8e8', '#d4f4ff', '#fff6d8', 2.7, 46, 20, '#d8f4ff', '#7fb8a0', 1.6),
  blossom: mood('#7fb8ff', '#ffe0f0', '#fff0e0', 2.7, 50, 40, '#ffe4f4', '#d8a0b8', 1.6),
  cave: mood('#120c1a', '#2a1c26', '#ffd8a8', 1.0, 70, 10, '#a89ad0', '#8a6448', 2.5, [38, 130]),
  shed: mood('#7a5a3a', '#c89a68', '#ffe0a8', 2.3, 48, -40, '#fff0d8', '#a87a50', 1.45, [70, 240]),
  indoor: mood('#f0dcb8', '#f4e4c8', '#fff0d0', 2.1, 58, 30, '#fff8ec', '#d8b890', 1.75, [90, 300]),
  basement: mood('#2f4858', '#5a7888', '#e0f4ff', 1.7, 62, -20, '#b8dcf0', '#5a7080', 1.6, [55, 190]),
  moon: mood('#1a1840', '#3a3468', '#c0d0ff', 1.6, 40, 0, '#9aa0e8', '#5a4a78', 1.75, [55, 190]),
  kitchen: mood('#dfeef4', '#f4faff', '#fff6e0', 2.3, 56, 40, '#ffffff', '#e0d0b8', 1.7, [90, 320]),
  ice: mood('#a8dcf8', '#e4f6ff', '#f0faff', 2.0, 60, 10, '#e8f8ff', '#a8d0e8', 1.75, [60, 210]),
  night: {
    zenith: '#0d1a45',
    horizon: '#4a5fa8',
    sunColor: '#b9c8ff', // the moon
    sunIntensity: 1.1,
    sunElevation: 46,
    sunAzimuth: -50,
    hemiSky: '#6d83d6',
    hemiGround: '#5a6a6c',
    hemiIntensity: 1.7,
    envIntensity: 0.3,
    stars: 1,
    exposure: 1.1,
  },
}
export const LIGHT = { shadowRange: 34, shadowAhead: 10 } // half-width of the sun's shadow box, m ahead of the player it sits

export const WIND = { sway: 0.55, speed: 1.1 } // m a giant blade's tip moves, rad/s
export const CLOUD_SHADOW = 0.2 // how much a passing cloud darkens the ground
export const FADE = { radius: 2.6 } // m around the camera-to-player line where scenery dissolves

// Default (fallback) character look, used only when player.glb cannot load.
export const CHARACTER_COLORS = { skin: '#f2c79a', suit: '#2f6fd0', hair: '#4a2f1c' }

export const MATERIAL_PBR = {
  PLAYER: { roughness: 0.7, metalness: 0 },
}

// --- Graphics presets, picked by the Bloxity graphics_quality setting ----------
// lawn = grass tufts around the player, followers = most ants drawn per other player,
// near = m within which ants use the detailed model.
export const GRAPHICS_PRESETS = {
  Low: { shadows: false, shadowMap: 512, antialias: false, dpr: 1, bloom: false, particles: 0.4, lawn: 500, followers: 25, near: 12 },
  Medium: { shadows: true, shadowMap: 1024, antialias: false, dpr: 1.35, bloom: false, particles: 0.65, lawn: 700, followers: 32, near: 12 },
  High: { shadows: true, shadowMap: 2048, antialias: true, dpr: 1.75, bloom: true, particles: 1, lawn: 3000, followers: 100, near: 17 },
  Ultra: { shadows: true, shadowMap: 4096, antialias: true, dpr: 2, bloom: true, particles: 1, lawn: 7000, followers: 100, near: 60 },
}
export const DETAIL = { phone: 0.46 } // segments of every built model on phones, against desktop

// Automatic quality (quality.js): steps of resolution first, then shadows, grass and particles.
export const AUTO_QUALITY = {
  lowFps: 45, // below this for `lowFor` s: one step down
  lowFor: 3,
  highFps: 57, // above this for `highFor` s: one step up again
  highFor: 14,
  steps: [
    { dpr: 1, shadows: true, lawn: 1, particles: 1 },
    { dpr: 0.85, shadows: true, lawn: 0.8, particles: 0.8 },
    { dpr: 0.72, shadows: true, lawn: 0.5, particles: 0.6 },
    { dpr: 0.62, shadows: false, lawn: 0.35, particles: 0.5 },
  ],
}

// Bloom (postfx.js): only HDR-bright pixels (above threshold, linear, before tone mapping) glow.
export const BLOOM = { strength: 0.5, radius: 0.45, threshold: 1.6 }

// Phones and tablets default to a lighter preset when the portal sends no value, and any preset is
// capped there (bloom is a full-screen multi-pass blur, so it stays off on phones).
export const COARSE_POINTER = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
export const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const DEFAULT_GRAPHICS = COARSE_POINTER ? 'Medium' : 'High'
export const MOBILE_GRAPHICS_CAP = { dpr: 1.5, shadowMap: 1024, particles: 0.65, lawn: 700, followers: 32, near: 12 }

// The preset to render with on this device.
export function graphicsPreset(name) {
  const p = GRAPHICS_PRESETS[name] ?? GRAPHICS_PRESETS[DEFAULT_GRAPHICS]
  if (!COARSE_POINTER) return p
  const out = { ...p, bloom: false }
  for (const [k, cap] of Object.entries(MOBILE_GRAPHICS_CAP)) out[k] = Math.min(p[k], cap)
  return out
}

// --- Touch controls (touch.js) --------------------------------------------------
export const TOUCH = {
  deadZone: 0.12, // fraction of the joystick radius that does nothing
  runAt: 0.92, // the stick pushed this far runs
  lookScale: 1.5, // touch drag pixels -> look, relative to a mouse pixel
  pinchPixelsPerNotch: 30, // finger spread change that equals one wheel notch
}

// --- Camera (camera.js) -------------------------------------------------------
export const CAMERA = {
  fov: 62,
  fovPortrait: 74, // vertical, on tall screens, so the sides are not cut off
  near: 0.3,
  far: 900,
  startPitch: 0.42, // radians above the horizon
  minPitch: -0.05,
  maxPitch: 1.3,
  distance: 13, // resting boom length, m
  minDistance: 6,
  maxDistance: 34,
  colonyPull: 10, // m further back with 100 ants ...
  loadPull: 1.5, // ... and per m of the carried food's radius
  loadLift: 0.5, // rad the view tips up at most behind a big load
  followLerp: 13, // 1/s: the one smoothing stage, on the point the camera follows
  targetHeight: 2, // m above the feet the camera looks at
  lookSensitivity: 0.0026, // rad per pixel of mouse movement
  zoomStep: 1.1, // m per wheel notch
  zoomEase: 5, // 1/s the zoom glides to its target
  speedFov: 5, // degrees the FOV widens at run speed
  speedEase: 3, // 1/s the speed framing eases in and out
  clearEase: 6, // 1/s the boom eases back out once a wall stops blocking it
  shake: 0.35, // m of the strongest shake
}

// --- Sound (audio/) ---------------------------------------------------------------
export const AUDIO = {
  voices: COARSE_POINTER ? 10 : 16, // effects at once
  same: 3, // of one kind
  gap: 0.05, // s between repeats of one kind
  outLevel: 0.8, // after the limiter
  musicLevel: 0.42, // at 100 % music volume
  fxLevel: 0.7,
  marchLevel: 0.34,
  musicRate: COARSE_POINTER ? 24000 : 32000, // Hz the music is rendered at
}

// --- Network (net/) -------------------------------------------------------------
export const NET = {
  poseEvery: 0.1, // s between position updates to the server
  interpDelay: 0.2, // s in the past the others are drawn
  clockDrift: 0.002, // s per packet the clock estimate may drift back up
  extrapolate: 0.22, // s a late position may be guessed ahead
  retryFor: 60, // s of trying to connect before playing offline
  retryMin: 1, // s before the first retry, doubling ...
  retryMax: 8, // ... up to this
  offlineAfter: 12, // s without a server before play starts offline while connecting goes on
}

// --- Bloxity (bloxity.js, avatar/) -------------------------------------------------
// SDK setting keys this game listens for; registering a listener makes the control appear in the
// portal's settings menu. (Boxity applies `fullscreen` itself.)
export const SETTINGS = {
  master_volume: { def: '80', type: 'number', min: 0, max: 100 },
  music_volume: { def: '80', type: 'number', min: 0, max: 100 },
  graphics_quality: { def: DEFAULT_GRAPHICS, type: 'enum', values: ['Low', 'Medium', 'High', 'Ultra'] },
  camera_sensitivity: { def: '1', type: 'number', min: 0.1, max: 5 },
  show_fps: { def: 'false', type: 'bool' },
}

// The base rig, measured from player.glb: origin at the feet, 6.4 units tall at bind pose.
export const RIG_HEIGHT = 6.4
// Bind-pose values of the rig nodes the SDK proportions drive.
export const RIG = { armOffsetX: 2, legOffsetX: 0.6, neckOffsetY: 0.6 }
// getProportions() ranges, straight from the SDK spec; clamped before they reach the scene graph.
export const PROPORTIONS = {
  height: { def: 1, min: 0.5, max: 1.6 },
  shoulderWidth: { def: 1, min: 0.5, max: 1.5 },
  armLength: { def: 1, min: 0.05, max: 3 },
  legOffsetX: { def: 1, min: -0.7, max: 5 },
  torsoScaleX: { def: 1, min: 0.3, max: 2 },
  neckHeight: { def: 1, min: 0.94, max: 1.2 },
  headScale: { def: 1, min: 0.3, max: 2.6 },
}

export const FONT_FAMILY = 'Fredoka'

export function clamp(n, min, max) {
  return n < min ? min : n > max ? max : n
}

// Coerce one raw SDK string against its SETTINGS entry.
export function coerceSetting(key, raw) {
  const spec = SETTINGS[key]
  if (!spec) return raw
  const value = raw === '' || raw == null ? spec.def : raw
  if (spec.type === 'bool') return value === 'true' || value === true
  if (spec.type === 'enum') return spec.values.includes(value) ? value : spec.def
  const n = Number(value)
  return clamp(Number.isFinite(n) ? n : Number(spec.def), spec.min, spec.max)
}
