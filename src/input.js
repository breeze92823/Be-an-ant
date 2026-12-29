// Keyboard + mouse. WASD/arrows move (camera-relative, consumed by player.js),
// mouse look while pointer-locked (click grabs, Esc releases; drag where it is
// refused or not yet granted) and wheel
// zoom (consumed by camera.js), edge-triggered actions cleared by their consumer.
// Touch controls (touch.js) write look/zoom/jump directly and move/sprint via
// setTouchMove/setTouchSprint, which are merged with the keys here.
const reasons = new Set()
// Nothing moves while there is a reason: 'ad', 'scene', 'down'.
export function freeze(reason, on) {
  if (on) reasons.add(reason)
  else reasons.delete(reason)
  inputState.frozen = reasons.size > 0
}
export const inputState = {
  move: { x: 0, z: 0 }, // x = strafe (+ right), z = forward (+ forward)
  look: { dx: 0, dy: 0 }, // raw pixels since the camera last read them
  zoom: 0, // wheel notches since the camera last read them (+ = away)
  sprint: false,
  jump: false, // edge: cleared by player.js
  action: false, // E or the big button is held (actions.js)
  frozen: false, // an ad break or a lost focus: nothing moves
}

// One wheel notch per WheelEvent.deltaMode (pixels, lines, pages), so a trackpad
// and a mouse zoom at the same rate.
const NOTCH_PER_DELTA = [1 / 100, 1 / 3, 1]

const held = new Set()
const keyActions = new Map() // code -> fn, for one-shot keys (mode toggle, day/night...)
let orbiting = false // right-drag fallback where pointer lock is refused
let canvas = null
const touch = { x: 0, z: 0, sprint: false, action: false }

export const isLocked = () => !!canvas && document.pointerLockElement === canvas
// One Escape does one thing: with the cursor taken it only gives it back, the next one opens Bloxity's menu.
// Most browsers keep the first Escape to themselves, some also pass it on: before or just after the unlock.
const SAME_ESCAPE = 250 // ms
let asked = false // a lock was asked for and has not landed yet
let cancelled = false // ... and is no longer wanted
let byGame = false // the coming unlock is ours, not Escape's
let escapedAt = -Infinity
// Pointer lock can reject (sandboxed frame, post-Escape cooldown); that is not a fault.
export function requestLock() {
  if (!canvas || isLocked() || inputState.frozen) return
  asked = true
  cancelled = false
  const r = canvas.requestPointerLock?.()
  if (r instanceof Promise) r.catch(() => (asked = false))
}
// Gives the cursor back: a window of ours, an ad, or the portal's menu needs it. A click on the world always takes
// it again. (Never wait for the portal to allow that: when its menu closes, the SDK reports nothing unless the
// cursor was taken when it opened, and after an Escape it never is.)
export function releaseLock() {
  if (asked) cancelled = true
  if (!isLocked()) return
  byGame = true
  document.exitPointerLock()
}
function onLockChange() {
  asked = false
  inputState.look.dx = inputState.look.dy = 0
  if (isLocked()) {
    orbiting = false
    if (cancelled) releaseLock()
  } else {
    if (!byGame) escapedAt = performance.now()
    byGame = false
  }
  cancelled = false
}

// Registers a one-shot key (fires on keydown, never on auto-repeat).
export function onKey(code, fn) {
  keyActions.set(code, fn)
}

function recomputeMove() {
  let x = 0
  let z = 0
  if (held.has('KeyW') || held.has('ArrowUp')) z += 1
  if (held.has('KeyS') || held.has('ArrowDown')) z -= 1
  if (held.has('KeyD') || held.has('ArrowRight')) x += 1
  if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1
  inputState.move.x = Math.max(-1, Math.min(1, x + touch.x))
  inputState.move.z = Math.max(-1, Math.min(1, z + touch.z))
  inputState.action = held.has('KeyE') || touch.action
  inputState.sprint = held.has('ShiftLeft') || held.has('ShiftRight') || touch.sprint
}

// Joystick vector, each axis -1..1 (analog: a half tilt walks at half speed).
export function setTouchMove(x, z) {
  touch.x = x
  touch.z = z
  recomputeMove()
}

export function setTouchSprint(on) {
  touch.sprint = on
  recomputeMove()
}

export function setTouchAction(on) {
  touch.action = on
  recomputeMove()
}
// Lets go of everything (ad break, tab switch).
export function releaseAll() {
  held.clear()
  orbiting = false
  touch.x = touch.z = 0
  touch.sprint = touch.action = false
  inputState.jump = false
  recomputeMove()
}

// showMenu opens Bloxity's menu; closeWindow closes an open game window first (true = there was one).
export function install(showMenu, canvasEl, closeWindow = () => false) {
  canvas = canvasEl
  document.addEventListener('pointerlockchange', onLockChange)
  document.addEventListener('pointerlockerror', () => (asked = false))
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && (isLocked() || performance.now() - escapedAt < SAME_ESCAPE)) {
      if (isLocked()) document.exitPointerLock()
      return
    }
    if (e.target instanceof HTMLInputElement || inputState.frozen) return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape') {
      if (closeWindow()) return
      releaseAll() // the menu takes the keyboard: no key may stay down behind it
      releaseLock() // also one that is still on its way
      showMenu()
      return
    }
    held.add(e.code)
    if (e.code === 'Space') inputState.jump = true
    keyActions.get(e.code)?.()
    recomputeMove()
  })
  window.addEventListener('keyup', (e) => {
    held.delete(e.code)
    recomputeMove()
  })
  window.addEventListener('pointerdown', (e) => {
    const onWorld = e.target === canvas
    if (e.button === 2 && !isLocked()) orbiting = true
    if (e.button === 0 && onWorld && e.pointerType === 'mouse') {
      // A click on the world takes the cursor (Esc gives it back; never on touch: there is no
      // cursor). Until the lock lands (or where it is refused) the drag turns the camera instead.
      requestLock()
      if (!isLocked()) orbiting = true
    }
  })
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0 || e.button === 2) orbiting = false
  })
  window.addEventListener('pointermove', (e) => {
    if (!orbiting && !isLocked()) return
    inputState.look.dx += e.movementX || 0
    inputState.look.dy += e.movementY || 0
  })
  // Only the game world zooms: a wheel over a HUD panel must not also move the camera.
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.target !== canvas) return
      e.preventDefault()
      inputState.zoom += e.deltaY * (NOTCH_PER_DELTA[e.deltaMode] ?? NOTCH_PER_DELTA[0])
    },
    { passive: false },
  )
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('blur', releaseAll)
}
