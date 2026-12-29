// Touch controls, shown on coarse-pointer devices (and whenever a finger touches the screen; a mouse click
// hides them again). Everything feeds inputState via input.js:
//   left zone   floating stick (appears under the thumb) -> move; pushed all the way it runs
//   right zone  one-finger drag -> look, two-finger pinch -> zoom
//   buttons     the big action button (what it does is set by actions.js), jump, drop
import './touch.css'
import { COARSE_POINTER, TOUCH } from './config.js'
import { inputState, requestLock, setTouchAction, setTouchMove, setTouchSprint } from './input.js'

function el(tag, className, html = '') {
  const e = document.createElement(tag)
  e.className = className
  e.innerHTML = html
  return e
}
const isFinger = (e) => e.pointerType === 'touch' || e.pointerType === 'pen'

// Keeps a finger's moves on its zone even when it slides off. Throws if the pointer is already gone; the
// zone still works without capture.
function capture(zone, id) {
  try {
    zone.setPointerCapture(id)
  } catch {
    // Ignore.
  }
}

// down / up handlers with no click delay, no focus and no emulated mouse.
function press(b, down, up) {
  let id = null
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (id !== null) return
    id = e.pointerId
    capture(b, id)
    b.classList.add('down')
    down()
  })
  const end = (e) => {
    if (e.pointerId !== id) return
    id = null
    b.classList.remove('down')
    up?.()
  }
  b.addEventListener('pointerup', end)
  b.addEventListener('pointercancel', end)
}

function installJoystick(zone) {
  const base = el('div', 'joy-base')
  const knob = el('div', 'joy-knob')
  base.appendChild(knob)
  zone.appendChild(base)
  let id = null
  let cx = 0
  let cy = 0
  let radius = 1
  const release = () => {
    id = null
    base.classList.remove('active', 'run')
    base.style.left = base.style.top = '' // back to its resting spot
    knob.style.transform = ''
    setTouchMove(0, 0)
    setTouchSprint(false)
  }
  zone.addEventListener('pointerdown', (e) => {
    if (!isFinger(e)) return requestLock()
    if (id !== null) return
    e.preventDefault()
    id = e.pointerId
    capture(zone, id)
    const zr = zone.getBoundingClientRect()
    radius = base.offsetWidth / 2
    cx = e.clientX
    cy = e.clientY
    base.style.left = `${cx - zr.left}px`
    base.style.top = `${cy - zr.top}px`
    base.classList.add('active')
  })
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return
    let dx = e.clientX - cx
    let dy = e.clientY - cy
    const len = Math.hypot(dx, dy)
    if (len > radius) {
      dx *= radius / len
      dy *= radius / len
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`
    const mag = Math.min(len / radius, 1)
    const live = mag < TOUCH.deadZone ? 0 : Math.min(1, ((mag - TOUCH.deadZone) / (1 - TOUCH.deadZone)) * 1.25)
    const k = len > 0 ? live / Math.min(len, radius) : 0
    setTouchMove(dx * k, -dy * k)
    const run = mag >= TOUCH.runAt
    setTouchSprint(run)
    base.classList.toggle('run', run)
  })
  zone.addEventListener('pointerup', (e) => e.pointerId === id && release())
  zone.addEventListener('pointercancel', (e) => e.pointerId === id && release())
  window.addEventListener('blur', release)
}

function installLook(zone) {
  const fingers = new Map() // pointerId -> { x, y }
  let pinch = 0 // finger spread last time, 0 = not pinching
  const spread = () => {
    const [a, b] = fingers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const lift = (e) => {
    fingers.delete(e.pointerId)
    pinch = fingers.size >= 2 ? spread() : 0
  }
  zone.addEventListener('pointerdown', (e) => {
    if (!isFinger(e)) return requestLock()
    e.preventDefault()
    capture(zone, e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size >= 2) pinch = spread()
  })
  zone.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x
    const dy = e.clientY - f.y
    f.x = e.clientX
    f.y = e.clientY
    if (fingers.size === 1) {
      inputState.look.dx += dx * TOUCH.lookScale
      inputState.look.dy += dy * TOUCH.lookScale
    } else {
      // Fingers apart = zoom in (negative notches), together = out.
      const now = spread()
      inputState.zoom -= (now - pinch) / TOUCH.pinchPixelsPerNotch
      pinch = now
    }
  })
  zone.addEventListener('pointerup', lift)
  zone.addEventListener('pointercancel', lift)
}

const JUMP = '<svg viewBox="0 0 24 24"><path d="M12 4 5 12h4v7h6v-7h4z"/></svg>'
const DROP = '<svg viewBox="0 0 24 24"><path d="M12 20 5 12h4V5h6v7h4z"/></svg>'
const HAND = '<svg viewBox="0 0 24 24"><path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V5a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v6c0 4-2.5 7-6.5 7S7.300 19 5.500 15.500L4 12.500c-.6-1.300 1-2.500 2-1.500z"/></svg>'

// Returns { setAction({ label, icon, sub, tone } | null), setProgress(0..1), setDrop(on), active() }.
export function installTouch({ onDrop, onUse, onSecond }) {
  const root = el('div', 'touch-root')
  const left = el('div', 'touch-zone touch-left')
  const right = el('div', 'touch-zone touch-right')
  installJoystick(left)
  installLook(right)
  const cluster = el('div', 'touch-cluster')
  const action = el('button', 'touch-btn action idle', `<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45"/></svg><span class="face">${HAND}</span><span class="cap"></span>`)
  const jump = el('button', 'touch-btn jump', JUMP)
  const drop = el('button', 'touch-btn drop', `${DROP}<span>Drop</span>`)
  const more = el('button', 'touch-btn more', '<span class="face"></span><span class="cap"></span>')
  more.hidden = true
  for (const b of [action, jump, drop, more]) b.type = 'button'
  jump.setAttribute('aria-label', 'Jump')
  drop.hidden = true
  press(action, () => {
    setTouchAction(true)
    onUse?.()
  }, () => setTouchAction(false))
  press(jump, () => {
    inputState.jump = true
  })
  press(drop, onDrop)
  press(more, () => onSecond?.())
  cluster.append(drop, more, jump, action)
  root.append(left, right, cluster)
  document.body.appendChild(root)

  const setVisible = (on) => {
    document.body.classList.toggle('touch-ui', on)
    if (!on) setTouchMove(0, 0)
  }
  setVisible(COARSE_POINTER)
  // Whatever the player last used decides which controls are on screen.
  window.addEventListener('pointerdown', (e) => {
    if (isFinger(e)) setVisible(true)
    else if (e.pointerType === 'mouse') setVisible(false)
  }, { capture: true })

  const ring = action.querySelector('circle')
  const face = action.querySelector('.face')
  const cap = action.querySelector('.cap')
  let shown = ''
  let shown2 = ''
  return {
    // A second thing within reach: { label, icon } or null.
    setSecond(a) {
      const key = a?.label ?? ''
      if (key === shown2) return
      shown2 = key
      more.hidden = !a
      if (!a) return
      more.querySelector('.face').innerHTML = a.icon ?? HAND
      more.querySelector('.cap').textContent = a.label
      more.setAttribute('aria-label', a.label)
    },
    active: () => document.body.classList.contains('touch-ui'),
    setAction(a) {
      const key = a ? `${a.label}|${a.sub ?? ''}|${a.tone ?? ''}|${a.icon ? 1 : 0}` : ''
      if (key === shown) return
      shown = key
      action.classList.toggle('idle', !a)
      action.classList.toggle('bad', a?.tone === 'bad')
      face.innerHTML = a?.icon ?? HAND
      cap.textContent = a ? a.sub || a.label : ''
      action.setAttribute('aria-label', a?.label ?? 'Nothing to do here')
    },
    setProgress(k) {
      ring.style.strokeDashoffset = `${283 * (1 - k)}`
    },
    setDrop(on) {
      drop.hidden = !on
    },
  }
}
