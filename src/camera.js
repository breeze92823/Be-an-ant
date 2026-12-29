// Third-person chase camera. It owns its yaw/pitch, follows the player through ONE smoothing stage, backs
// off as the colony and its load grow, widens a little at a run, and is pulled in by walls (plants dissolve
// instead, see world/materials.js). Shake and the level-up pull-back are added on top.
import { inputState } from './input.js'
import { player } from './player.js'
import { segmentClear } from './physics.js'
import { CAMERA, REDUCED_MOTION } from './config.js'
import { MOVE } from './game/data.js'

const state = { yaw: 0, pitch: CAMERA.startPitch }
const TELEPORT_DISTANCE = 15 // a same-frame jump bigger than this is a respawn: snap

// Driven by the Bloxity `camera_sensitivity` setting.
let sensitivity = 1
export function setCameraSensitivity(value) {
  sensitivity = value
}

const followed = { x: 0, y: 0, z: 0 } // smoothed feet position
const last = { x: 0, y: 0, z: 0 }
const look = { x: 0, y: 0, z: 0 }
let initialised = false
let zoomTarget = CAMERA.distance
let zoomEased = CAMERA.distance
let extra = 0 // colony + load pull-back, eased
let extraTarget = 0
let lift = 0 // rad the view tips up so a big load does not hide the ant
let liftTarget = 0
let rush = 0 // eased 0..1 run factor
let clearance = 1 // 0..1 of the boom the walls allow, eased back out
let shake = 0
let pull = 0 // s left of a show pull-back
let pullSize = 0
let push = 0 // the small push-in of a lift

export const getYaw = () => state.yaw
export const cameraTarget = look

// Snaps the orbit to sit directly behind the player.
export function syncYawToPlayer() {
  state.yaw = player.facing + Math.PI
  state.pitch = CAMERA.startPitch
}
export function setColony(ants, loadRadius) {
  extraTarget = CAMERA.colonyPull * Math.min(1, ants / 100) ** 0.6 + CAMERA.loadPull * loadRadius
  liftTarget = loadRadius > 1.35 ? Math.min(CAMERA.loadLift, loadRadius * 0.09) : 0
}
export function addShake(k) {
  if (!REDUCED_MOTION) shake = Math.min(1, shake + k)
}
export function pushIn(k = 1) {
  if (!REDUCED_MOTION) push = Math.max(push, k)
}
export function pullBack(seconds, metres) {
  pull = seconds
  pullSize = metres
}

// A scene takes the camera over: fn(camera, dt) places it; null gives it back.
let shot = null
export const setShot = (fn) => (shot = fn)
export const setYaw = (yaw, pitch = CAMERA.startPitch) => Object.assign(state, { yaw, pitch })
let fightPull = 0
export const setFight = (on) => (fightPull = on ? 5 : 0)

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const ease = (rate, dt) => 1 - Math.exp(-rate * dt)

export function update(camera, dt) {
  if (shot) {
    inputState.look.dx = inputState.look.dy = inputState.zoom = 0
    initialised = false
    shot(camera, dt)
    return
  }
  if (!inputState.frozen) {
    state.yaw -= inputState.look.dx * CAMERA.lookSensitivity * sensitivity
    state.pitch = clamp(state.pitch + inputState.look.dy * CAMERA.lookSensitivity * sensitivity, CAMERA.minPitch, CAMERA.maxPitch)
    zoomTarget = clamp(zoomTarget + inputState.zoom * CAMERA.zoomStep, CAMERA.minDistance, CAMERA.maxDistance)
  }
  inputState.look.dx = inputState.look.dy = inputState.zoom = 0

  const p = player.renderPosition
  const teleported = initialised && Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) > TELEPORT_DISTANCE
  last.x = p.x
  last.y = p.y
  last.z = p.z
  if (teleported) syncYawToPlayer()
  if (!initialised || teleported) {
    followed.x = p.x
    followed.y = p.y
    followed.z = p.z
    clearance = 1
    initialised = true
  } else {
    const t = ease(CAMERA.followLerp, dt)
    followed.x += (p.x - followed.x) * t
    followed.y += (p.y - followed.y) * t * 0.7
    followed.z += (p.z - followed.z) * t
  }

  const speed = Math.hypot(player.velocity.x, player.velocity.z)
  rush += (clamp((speed - MOVE.walk) / (MOVE.run - MOVE.walk), 0, 1) - rush) * ease(CAMERA.speedEase, dt)
  // Tall screens see less to the sides: a wider lens there.
  const base = camera.aspect < 1 ? CAMERA.fovPortrait : CAMERA.fov
  const fov = base + (REDUCED_MOTION ? 0 : CAMERA.speedFov * rush) - push * 3
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }

  zoomEased += (zoomTarget - zoomEased) * ease(CAMERA.zoomEase, dt)
  extra += (extraTarget + fightPull - extra) * ease(1.8, dt)
  push *= Math.exp(-7 * dt)
  let show = 0
  if (pull > 0) {
    pull -= dt
    show = Math.min(1, pull / 0.8) * pullSize
  }
  pullEased += (show - pullEased) * ease(3.5, dt)
  const distance = Math.max(2, zoomEased + extra + pullEased - push * 0.9)

  look.x = followed.x
  look.y = followed.y + CAMERA.targetHeight + extra * 0.16
  look.z = followed.z

  lift += (liftTarget - lift) * ease(2, dt)
  const pitch = Math.min(CAMERA.maxPitch, state.pitch + lift * Math.max(0, 1 - state.pitch / CAMERA.maxPitch))
  const cp = Math.cos(pitch)
  const px = look.x + Math.sin(state.yaw) * cp * distance
  const py = Math.max(0.6, look.y + Math.sin(pitch) * distance)
  const pz = look.z + Math.cos(state.yaw) * cp * distance

  // Never inside a wall: pull in at once, ease back out once it is clear.
  const hit = segmentClear(look.x, look.y, look.z, px, py, pz)
  const want = hit < 1 ? Math.max(0.12, hit - 0.06) : 1
  clearance = want < clearance ? want : clearance + (want - clearance) * ease(CAMERA.clearEase, dt)

  camera.position.set(look.x + (px - look.x) * clearance, look.y + (py - look.y) * clearance, look.z + (pz - look.z) * clearance)
  camera.lookAt(look.x, look.y, look.z)
  if (shake > 0.01) {
    shake *= Math.exp(-6 * dt)
    const a = shake * shake * CAMERA.shake
    const t = performance.now() / 1000
    camera.position.x += Math.sin(t * 61) * a
    camera.position.y += Math.sin(t * 73 + 1) * a
    camera.position.z += Math.sin(t * 67 + 2) * a
  }
}
let pullEased = 0
