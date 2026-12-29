// Short films: opening a gate, a first look at a new zone, hatching a special ant. Black bars, no HUD, the camera on
// its own way. Every film can be skipped after a second, and ends with the controls back whatever happens.
import { Vector3 } from 'three'
import { REDUCED_MOTION } from './config.js'
import { setShot, setYaw } from './camera.js'
import { freeze } from './input.js'

const v = new Vector3()
const smooth = (u) => { const t = Math.min(1, Math.max(0, u)); return t * t * (3 - 2 * t) }
export const lerp = (a, b, u) => a + (b - a) * u

export function createScenes({ audio }) {
  const root = document.createElement('div')
  root.className = 'film'
  root.innerHTML = '<i class="bar-t"></i><i class="bar-b"></i><div class="fade"></div><div class="name"><b></b><span></span></div><button type="button" class="skip">Skip</button>'
  document.body.append(root)
  const fadeEl = root.querySelector('.fade')
  const nameEl = root.querySelector('.name')
  const skipEl = root.querySelector('.skip')
  let film = null // { t, seconds, update(t, dt), shot(camera, t), end(skipped), canSkip }
  let fadeTimer = 0

  function finish(skipped) {
    const f = film
    if (!f) return
    film = null
    setShot(null)
    root.classList.remove('on')
    document.body.classList.remove('film-on')
    freeze('scene', false)
    f.end?.(skipped)
  }
  const skip = () => {
    if (film && film.t > 1 && film.canSkip !== false) finish(true)
  }
  skipEl.addEventListener('click', skip)
  window.addEventListener('keydown', (e) => {
    if (film && ['Space', 'KeyE', 'Escape'].includes(e.code)) {
      e.preventDefault()
      e.stopPropagation()
      skip()
    }
  }, { capture: true })

  return {
    get on() {
      return !!film
    },
    play(f) {
      if (film) finish(true)
      film = { t: 0, ...f }
      root.classList.add('on')
      document.body.classList.add('film-on')
      freeze('scene', true)
      if (f.shot) setShot((camera, dt) => {
        if (film?.shot) film.shot(camera, film.t, dt)
      })
      skipEl.hidden = true
    },
    stop: () => finish(true),
    skip,
    // Black for a moment while a zone is exchanged.
    fade(on, seconds = 0.22) {
      fadeEl.style.transitionDuration = `${seconds}s`
      fadeEl.classList.toggle('on', on)
      clearTimeout(fadeTimer)
      if (on) fadeTimer = setTimeout(() => fadeEl.classList.remove('on'), 6000) // never stuck in the dark
    },
    name(title, sub = '') {
      nameEl.querySelector('b').textContent = title
      nameEl.querySelector('span').textContent = sub
      nameEl.classList.remove('show')
      void nameEl.offsetWidth
      nameEl.classList.add('show')
      setTimeout(() => nameEl.classList.remove('show'), 2600)
    },
    update(dt) {
      if (!film) return
      film.t += dt
      if (skipEl.hidden && film.t > 1 && film.canSkip !== false) skipEl.hidden = false
      film.update?.(film.t, dt)
      if (film && film.t >= film.seconds) finish(false)
    },
    // A look at (x, y, z) from a point that glides from a to b.
    glide(camera, a, b, u, at) {
      const k = REDUCED_MOTION ? 1 : smooth(u)
      camera.position.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k))
      camera.lookAt(v.set(...at))
      if (camera.fov !== 56) {
        camera.fov = 56
        camera.updateProjectionMatrix()
      }
    },
    setYaw,
    audio,
  }
}
