// Bloxity avatar CDN: asset URL builders for what the game puts on its own character. Mirrors the path convention the
// Legion SDK's own customizer uses, so an item id resolves to the exact asset
// it would load. Pure string-building only — avatar/loader.js is the
// sole consumer. Ported from Clean Leaves for Loot.

import { environment } from '../bloxity.js'

const avatars = () => `${environment().staticUrl}/avatars`

// The SDK's own "nothing equipped" sentinels — '' / 'undefined' (as literal
// strings) / null for hats/back items — collapsed to one check so callers
// don't need to know which sentinel a given slot uses.
export function isEquipped(id) {
  return id != null && id !== '-1' && id !== -1 && id !== '' && id !== 'undefined' && id !== 'null'
}

// The slots an ant shows: everything on the head. `part` swaps the base rig's head mesh; `item` slots are extra
// .obj meshes on the neck bone.
export const AVATAR_SLOTS = [
  { key: 'headId', kind: 'part', type: 'head', replaces: 'default_head' },
  { key: 'hatId', kind: 'item', type: 'hats', attach: 'Neck1', at: [0, 0.8, 0] },
  { key: 'hairId', kind: 'item', type: 'hats', attach: 'Neck1', at: [0, 0.8, 0] },
  { key: 'maskId', kind: 'item', type: 'hats', attach: 'Neck1', at: [0, 0.8, 0] },
]

export function partUrl(slot, id) {
  const suffix = slot.side ? `_${slot.side}` : ''
  return `${avatars()}/parts/${slot.type}/${id}${suffix}.glb`
}

export function itemUrls(slot, id) {
  return {
    mesh: `${avatars()}/items/${slot.type}/${id}.obj`,
    texture: `${avatars()}/textures/${slot.type}/${id}.png`,
  }
}

export function skinUrl(id) {
  return `${avatars()}/skins/${id}.png`
}

// The skin with the worn face, shirt and pants drawn on, built by hand for
// players whose SDK we can't ask (the docs' pattern). Null when none of the
// four is equipped, so the plain skin path is used.
export function composedSkinUrl(equipped) {
  if (!equipped) return null
  const { skinId, pantsId, shirtId, faceId, makeupId } = equipped
  if (![pantsId, shirtId, faceId, makeupId].some(isEquipped)) return null
  let name = `s${isEquipped(skinId) ? skinId : 0}`
  if (isEquipped(pantsId)) name += `_pn${pantsId}`
  if (isEquipped(shirtId)) name += `_sh${shirtId}`
  if (isEquipped(faceId)) name += `_fc${faceId}`
  if (isEquipped(makeupId)) name += `_mu${makeupId}`
  return `${environment().apiUrl}/v1/avatar/skin-texture/${name}.png`
}

// --- Catalogue ---------------------------------------------------------
// The portal's own renderer resolves each item through the public catalogue
// (`assetPaths` per item) rather than a URL pattern, so an item stored
// somewhere unexpected still loads. Cached by id; a failed lookup resolves to
// null so callers fall back to the pattern URLs above.
const catalogue = new Map()

export function describeItem(id) {
  if (!isEquipped(id)) return Promise.resolve(null)
  const key = String(id)
  let request = catalogue.get(key)
  if (!request) {
    request = fetch(`${environment().apiUrl}/v1/avatar/items/${encodeURIComponent(key)}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .catch(() => null)
    catalogue.set(key, request)
  }
  return request
}

// `assetPaths` entries are host-relative ('/avatars/...') or absolute.
export function assetUrl(path) {
  if (!path) return null
  return path.startsWith('http') ? path : `${environment().staticUrl}${path}`
}
