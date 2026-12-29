// Tileable ground and wall pictures, painted into small canvases when a zone needs them and freed with it.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { mulberry32 } from '../textures.js'
import { lawnTexture, soilTexture } from './ground.js'

const S = 256
// m = metres one tile covers; paint(g, rand, colour).
const speckle = (g, rand, n, tones, r0, r1, a = 0.5) => {
  for (let i = 0; i < n; i++) {
    const x = rand() * S
    const y = rand() * S
    const r = r0 + rand() ** 2 * (r1 - r0)
    g.globalAlpha = a * (0.4 + rand() * 0.6)
    g.fillStyle = tones[(rand() * tones.length) | 0]
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -r || x + ox > S + r || y + oy < -r || y + oy > S + r) continue
      g.beginPath()
      g.arc(x + ox, y + oy, r, 0, 7)
      g.fill()
    }
  }
  g.globalAlpha = 1
}
const strokes = (g, rand, n, tones, len, wide) => {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.25 + rand() * 0.4
    g.strokeStyle = tones[(rand() * tones.length) | 0]
    g.lineWidth = wide * (0.5 + rand())
    const x = rand() * S
    const y = rand() * S
    for (const ox of [0, -S]) {
      g.beginPath()
      g.moveTo(x + ox, y)
      g.lineTo(x + ox + len, y + (rand() - 0.5) * 2)
      g.stroke()
    }
  }
  g.globalAlpha = 1
}
const PATTERN = {
  planks: { m: 14, paint(g, rand) {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#d8d2c8', '#c8c2b6', '#e2dcd0', '#cec8bc'][i]
      g.fillRect(0, i * 64, S, 64)
    }
    strokes(g, rand, 260, ['#a89f90', '#efe9dc', '#bdb4a4'], 90, 1.6)
    g.fillStyle = '#6f675c'
    for (let i = 0; i < 4; i++) {
      g.fillRect(0, i * 64, S, 3)
      g.fillRect((i * 97) % S, i * 64, 3, 64)
    }
  } },
  boards: { m: 18, paint(g, rand) {
    for (let i = 0; i < 5; i++) {
      g.fillStyle = ['#b98a5c', '#a87a4e', '#c4956a', '#b08256', '#a27448'][i]
      g.fillRect(i * 51.2, 0, 52, S)
    }
    g.save()
    g.rotate(Math.PI / 2)
    g.translate(0, -S)
    strokes(g, rand, 220, ['#7d5530', '#d8aa7c', '#946a42'], 110, 1.6)
    g.restore()
    g.fillStyle = '#4a2f1a'
    for (let i = 0; i < 5; i++) g.fillRect(i * 51.2, 0, 4, S)
  } },
  tiles: { m: 16, paint(g, rand) {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? '#ffffff' : '#c4ccd4'
      g.fillRect(i * 128, j * 128, 128, 128)
    }
    speckle(g, rand, 160, ['#ffffff', '#b4bcc4'], 2, 12, 0.3)
    g.fillStyle = '#8a929c'
    for (const k of [0, 128]) {
      g.fillRect(k - 2, 0, 5, S)
      g.fillRect(0, k - 2, S, 5)
    }
  } },
  tile: { m: 12, paint(g, rand, c) {
    g.fillStyle = c ?? '#cfeaf4'
    g.fillRect(0, 0, S, S)
    g.fillStyle = '#ffffff'
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(i * 64 + 4, j * 64 + 4, 57, 57)
    g.fillStyle = '#ff9a5a'
    for (const [i, j] of [[0, 1], [2, 3]]) g.fillRect(i * 64 + 4, j * 64 + 4, 57, 57)
    speckle(g, rand, 60, ['#ffffff'], 3, 9, 0.35)
  } },
  carpet: { m: 20, paint(g, rand) {
    g.fillStyle = '#e8d8d8'
    g.fillRect(0, 0, S, S)
    speckle(g, rand, 2600, ['#ffffff', '#c4b0b0', '#d8c4c4'], 1, 3.4, 0.6)
    g.strokeStyle = '#ffe9a8'
    g.lineWidth = 7
    for (const [x, y] of [[64, 64], [192, 192]]) {
      g.beginPath()
      g.moveTo(x, y - 40)
      g.lineTo(x + 40, y)
      g.lineTo(x, y + 40)
      g.lineTo(x - 40, y)
      g.closePath()
      g.stroke()
    }
  } },
  mat: { m: 24, paint(g, rand) {
    const c = ['#ff9a9f', '#ffe28a', '#9ad0ff', '#aee89a']
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = c[i * 2 + j]
      g.fillRect(i * 128, j * 128, 128, 128)
    }
    // Puzzle knobs.
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = c[i * 2 + j]
      g.beginPath()
      g.arc((i * 128 + 128) % S, j * 128 + 64, 15, 0, 7)
      g.fill()
      g.beginPath()
      g.arc(i * 128 + 64, (j * 128 + 128) % S, 15, 0, 7)
      g.fill()
    }
    speckle(g, rand, 300, ['#ffffff'], 1, 3, 0.25)
  } },
  blanket: { m: 22, paint(g, rand) {
    g.fillStyle = '#fff4f0'
    g.fillRect(0, 0, S, S)
    g.fillStyle = 'rgba(226,52,60,0.62)'
    for (const k of [0, 128]) {
      g.fillRect(k, 0, 64, S)
      g.fillRect(0, k, S, 64)
    }
    strokes(g, rand, 500, ['#ffffff', '#f0c4c4'], 26, 1)
  } },
  frost: { m: 20, paint(g, rand) {
    g.fillStyle = '#e4f2fb'
    g.fillRect(0, 0, S, S)
    speckle(g, rand, 420, ['#ffffff', '#c4e2f4', '#f4fbff'], 3, 22, 0.45)
    g.strokeStyle = '#ffffff'
    g.lineWidth = 1.6
    for (let i = 0; i < 12; i++) {
      const x = 24 + rand() * 208
      const y = 24 + rand() * 208
      for (let k = 0; k < 6; k++) {
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + Math.cos(k * 1.047) * 15, y + Math.sin(k * 1.047) * 15)
        g.stroke()
      }
    }
  } },
  paper: { m: 26, paint(g, rand, c) {
    g.fillStyle = c ?? '#f2d9a8'
    g.fillRect(0, 0, S, S)
    g.fillStyle = 'rgba(255,255,255,0.34)'
    for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 32, S)
    g.fillStyle = 'rgba(200,80,90,0.55)'
    for (const [x, y] of [[48, 50], [176, 50], [112, 178], [240, 178]]) for (let k = 0; k < 5; k++) {
      g.beginPath()
      g.arc(x + Math.cos(k * 1.257) * 8, y + Math.sin(k * 1.257) * 8, 6, 0, 7)
      g.fill()
    }
    speckle(g, rand, 120, ['#ffffff'], 2, 8, 0.12)
  } },
  brick: { m: 16, paint(g, rand) {
    g.fillStyle = '#8a8f98'
    g.fillRect(0, 0, S, S)
    for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
      g.fillStyle = ['#7f94a8', '#6f8498', '#8ba0b2', '#768a9e'][(rand() * 4) | 0]
      g.fillRect(i * 64 + (j % 2 ? 32 : 0) + 3, j * 32 + 3, 58, 26)
    }
    speckle(g, rand, 260, ['#5a6a7a', '#a8b8c8'], 1, 6, 0.3)
  } },
  cave: { m: 24, paint(g, rand) {
    g.fillStyle = '#7a5238'
    g.fillRect(0, 0, S, S)
    speckle(g, rand, 900, ['#5f3c26', '#94684a', '#6b452c', '#a87a58'], 2, 26, 0.4)
    speckle(g, rand, 26, ['#c9b8a8', '#8e8794'], 3, 9, 0.8)
  } },
  hedge: { m: 14, paint(g, rand) {
    g.fillStyle = '#2f7f34'
    g.fillRect(0, 0, S, S)
    speckle(g, rand, 1500, ['#256a2c', '#3f9b3c', '#5fc048', '#2f8a38', '#8be05a'], 4, 14, 0.75)
    speckle(g, rand, 14, ['#ff9ad5', '#ffffff', '#ffd23f'], 4, 7, 1)
  } },
  ice: { m: 26, paint(g, rand) {
    const r = g.createLinearGradient(0, 0, 0, S)
    r.addColorStop(0, '#eaf8ff')
    r.addColorStop(0.5, '#b8e2f8')
    r.addColorStop(1, '#eaf8ff')
    g.fillStyle = r
    g.fillRect(0, 0, S, S)
    speckle(g, rand, 90, ['#ffffff', '#a0d4f0'], 5, 34, 0.35)
    g.fillStyle = 'rgba(120,170,200,0.45)'
    for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 5, S)
  } },
  house: { m: 18, paint(g, rand) {
    for (let i = 0; i < 6; i++) {
      const r = g.createLinearGradient(0, i * 42.7, 0, i * 42.7 + 42)
      r.addColorStop(0, '#ffffff')
      r.addColorStop(0.85, '#dbe6f0')
      r.addColorStop(1, '#93a4b4')
      g.fillStyle = r
      g.fillRect(0, i * 42.7, S, 43)
    }
    strokes(g, rand, 90, ['#ffffff', '#c8d4e0'], 60, 1)
  } },
  pond: { m: 18, paint(g, rand) {
    g.fillStyle = '#8fb07a'
    g.fillRect(0, 0, S, S)
    speckle(g, rand, 900, ['#7a9a68', '#a8c48a', '#6f9478', '#b8b48a'], 2, 16, 0.45)
    speckle(g, rand, 60, ['#d8d0b8', '#9aa4a0'], 3, 8, 0.8)
  } },
}
export function pattern(kind, color) {
  if (kind === 'lawn') return { map: lawnTexture(), m: 11, shared: true }
  if (kind === 'dirt') return { map: soilTexture(), m: 7, shared: true }
  const p = PATTERN[kind] ?? PATTERN.planks
  const c = document.createElement('canvas')
  c.width = c.height = S
  p.paint(c.getContext('2d'), mulberry32(kind.length * 97 + 5), color)
  const map = new CanvasTexture(c)
  map.wrapS = map.wrapT = RepeatWrapping
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return { map, m: p.m, shared: false }
}
