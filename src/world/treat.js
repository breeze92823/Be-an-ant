// The Team Lift treat in the middle of the garden: falls from the sky, trembles while ants strain under it,
// rises, and bursts into Cookies.
import { InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Euler, Vector3 } from 'three'
import { AREA } from '../config.js'
import { TREAT } from '../game/data.js'
import { treatWeight } from '../game/rules.js'
import { foodGeometry } from '../food/models.js'
import { foodMaterial } from '../food/material.js'

const m4 = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const v = new Vector3()
const s3 = new Vector3()
export function createTreat(scene) {
  let mesh = null
  let info = null
  let landed = false
  const { x, z } = AREA.middle
  const drop = () => {
    if (!mesh) return
    scene.remove(mesh)
    mesh.geometry.dispose()
    mesh.dispose()
    mesh = null
  }
  const material = foodMaterial()
  let active = true
  return {
    x, z,
    get info() {
      return info
    },
    // The server's view of it, or null.
    set(next) {
      if (!next || next.kind !== info?.kind || !mesh) {
        drop()
        landed = false
      }
      info = next
      if (next && !mesh) {
        const geo = foodGeometry(next.kind).clone()
        geo.setAttribute('gold', new InstancedBufferAttribute(new Float32Array(1), 1))
        mesh = new InstancedMesh(geo, material, 1)
        mesh.castShadow = true
        mesh.frustumCulled = false
        scene.add(mesh)
      }
    },
    setActive(on) {
      active = on
      if (mesh) mesh.visible = false
    },
    weight: (now) => (info ? treatWeight(info.kg, Math.max(0, (now - info.landAt) / 1000)) : 0),
    isDown: (now) => active && !!info && now >= info.landAt && !info.liftAt,
    update(t, now, onLand) {
      if (!mesh || !info || !active) return
      const until = (info.landAt - now) / 1000
      let y = 0.05
      let sq = 0
      let shake = 0
      if (until > 0) y = until < 0.9 ? (until / 0.9) ** 1.6 * 70 : 200
      else {
        if (!landed) {
          landed = true
          if (until > -2) onLand()
        }
        const since = -until
        sq = since < 0.5 ? Math.sin((since / 0.5) * Math.PI) * 0.24 * (1 - since) : 0
        shake = info.team.length ? 0.35 : 0
      }
      if (info.liftAt) {
        const u = 1 - Math.max(0, (info.liftAt - now) / 1000 / TREAT.hold)
        shake = 1 - u * 0.5
        y += u ** 1.5 * 5
      }
      const s = TREAT.size
      const j = shake * 0.1
      e.set(Math.sin(t * 31) * 0.02 * shake, 0.4 + t * 0.05, Math.sin(t * 27 + 1) * 0.02 * shake)
      mesh.setMatrixAt(0, m4.compose(v.set(x + Math.sin(t * 43) * j, y, z + Math.cos(t * 39) * j), q.setFromEuler(e), s3.set(s * (1 + sq * 0.5), s * (1 - sq), s * (1 + sq * 0.5))))
      mesh.instanceMatrix.needsUpdate = true
      mesh.visible = y < 100
    },
  }
}
