// The garden without a server: the same simulation the server runs, in the page. Used while there is no
// server to reach (SDK blocked, server asleep, `npm run dev`). Progress is kept in this browser only and is
// never sent to the server, so it can not be used to cheat there.
import { Sim } from '../game/sim.js'

const KEY = 'be-an-ant-offline'
const TICK = 50
const SAVE_EVERY = 5000

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null')
  } catch {
    return null
  }
}

export function connectLocal({ name, look, onMessage, onSim }) {
  const id = 'me'
  // Messages are handed over after the current call, like a real connection.
  const queue = []
  let open = true
  const sim = new Sim({
    now: () => Date.now(),
    out: (to, type, msg) => {
      if (to !== '*' && to !== id) return
      queue.push([type, msg])
      if (queue.length === 1) queueMicrotask(flush)
    },
  })
  function flush() {
    for (const [type, msg] of queue.splice(0)) if (open) onMessage(type, structuredClone(msg))
  }
  function save() {
    const p = sim.players.get(id)
    if (!p) return
    try {
      localStorage.setItem(KEY, JSON.stringify(p.profile))
    } catch {
      // Private mode or full storage: this visit only.
    }
  }
  sim.join(id, { profile: load(), name, look })
  onSim?.(sim)
  let savedAt = Date.now()
  const timer = setInterval(() => {
    sim.tick()
    const pos = sim.positions().filter((p) => p[0] !== id)
    if (pos.length) onMessage('pos', { t: Date.now(), p: pos })
    if (Date.now() - savedAt > SAVE_EVERY) {
      savedAt = Date.now()
      save()
    }
  }, TICK)
  const onHide = () => document.hidden && save()
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', save)
  return {
    mode: 'offline',
    send: (type, msg) => open && sim.handle(id, type, msg === undefined ? undefined : structuredClone(msg)),
    close() {
      save()
      open = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
    },
  }
}
