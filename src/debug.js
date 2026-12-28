// Dev only: a small panel with FPS, draw calls, triangles, ants and sounds (F3 or ?debug).
export function createDebug(renderer, extra) {
  const el = document.createElement('pre')
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:6px 9px;border-radius:8px;background:rgba(0,0,0,.65);color:#9f9;font:11px/1.35 monospace;pointer-events:none'
  el.hidden = !new URLSearchParams(location.search).has('debug')
  document.body.append(el)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'F3') {
      e.preventDefault()
      el.hidden = !el.hidden
    }
  })
  let next = 0
  return (now) => {
    if (el.hidden || now < next) return
    next = now + 500
    el.textContent = Object.entries(extra()).map(([k, v]) => `${k}: ${v}`).join('\n')
  }
}
