// Watches the frame rate and trades detail for speed when it stays low (resolution, shadows, grass,
// particles), then tries one step up again after a long calm stretch. Phones stay at 30+ this way.
import { AUTO_QUALITY } from './config.js'

export function createQuality(onChange) {
  let step = 0
  let low = 0
  let high = 0
  let bad = 0 // times a step up had to be taken back: wait longer before the next try
  let frames = 0
  let time = 0
  const q = {
    fps: 60,
    get step() {
      return step
    },
    current: () => AUTO_QUALITY.steps[step],
    reset() {
      step = low = high = bad = 0
    },
    // dt = real seconds since the last frame.
    frame(dt) {
      if (dt > 0.5) return // hidden tab, breakpoint
      frames++
      time += dt
      if (time < 0.5) return
      q.fps = frames / time
      const span = time
      frames = time = 0
      if (document.hidden) return
      low = q.fps < AUTO_QUALITY.lowFps ? low + span : 0
      high = q.fps > AUTO_QUALITY.highFps ? high + span : 0
      if (low >= AUTO_QUALITY.lowFor && step < AUTO_QUALITY.steps.length - 1) {
        if (step === q.tried) bad++
        step++
        low = high = 0
        onChange(q.current())
      } else if (high >= AUTO_QUALITY.highFor * (1 + bad * 2) && step > 0) {
        step--
        q.tried = step
        low = high = 0
        onChange(q.current())
      }
    },
  }
  return q
}
