// The yellow arrow beside the player: points home while carrying, or at what the first-minute guide wants.
import { Group, Mesh, MeshBasicMaterial, Shape, BackSide, Color } from 'three'
import { extrude, at } from '../world/geo.js'

export function createArrow(scene) {
  const s = new Shape()
  s.moveTo(0, 0.95)
  s.lineTo(0.75, 0.12)
  s.lineTo(0.3, 0.12)
  s.lineTo(0.3, -0.75)
  s.lineTo(-0.3, -0.75)
  s.lineTo(-0.3, 0.12)
  s.lineTo(-0.75, 0.12)
  s.closePath()
  const geo = at(extrude(s, 0.26, 0.05, 1), 0, 0, 0, [Math.PI / 2, 0, 0])
  const big = at(extrude(s, 0.4, 0.16, 1), 0, 0.07, 0, [Math.PI / 2, 0, 0])
  const group = new Group()
  const top = new Mesh(geo, new MeshBasicMaterial({ color: new Color('#ffd400'), fog: false }))
  const edge = new Mesh(big, new MeshBasicMaterial({ color: '#17131c', side: BackSide, fog: false }))
  group.add(edge, top)
  group.visible = false
  scene.add(group)
  let shown = 0
  return {
    // from = the player's position, to = { x, z } or null
    update(dt, t, from, to, reach = 2.7) {
      const d = to ? Math.hypot(to.x - from.x, to.z - from.z) : 0
      const on = !!to && d > 3.2
      shown += ((on ? 1 : 0) - shown) * (1 - Math.exp(-12 * dt))
      group.visible = shown > 0.03
      if (!group.visible || !to) return
      const a = Math.atan2(to.x - from.x, to.z - from.z)
      const r = reach + Math.sin(t * 5) * 0.28
      group.position.set(from.x + Math.sin(a) * r, from.y + 1.1, from.z + Math.cos(a) * r)
      group.rotation.y = a
      group.scale.setScalar(shown)
    },
  }
}
