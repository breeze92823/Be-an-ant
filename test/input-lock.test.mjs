// Taking and giving back the cursor, next to Bloxity's Escape menu. input.js runs against a small stand-in page.
import assert from 'node:assert/strict'
import test from 'node:test'

class Input {}
globalThis.HTMLInputElement = Input
function target() {
  const fns = {}
  return {
    addEventListener: (type, fn) => (fns[type] ??= []).push(fn),
    fire: (type, e = {}) => (fns[type] ?? []).forEach((fn) => fn({ preventDefault() {}, ...e })),
  }
}
let copy = 0
async function page() {
  const win = (globalThis.window = target())
  const doc = (globalThis.document = Object.assign(target(), { pointerLockElement: null }))
  const set = (el) => {
    doc.pointerLockElement = el
    doc.fire('pointerlockchange')
  }
  const p = { menus: 0, open: false, late: null }
  const canvas = {
    requestPointerLock() {
      if (p.slow) p.late = () => set(canvas)
      else set(canvas)
      return Promise.resolve()
    },
  }
  doc.exitPointerLock = () => doc.pointerLockElement && set(null)
  const input = await import(`../src/input.js?${copy++}`)
  input.install(() => p.menus++, canvas, () => p.open && !(p.open = false))
  const key = (code = 'Escape', more = {}) => win.fire('keydown', { code, target: {}, ...more })
  return Object.assign(p, {
    input, key, win,
    click: () => win.fire('pointerdown', { target: canvas, button: 0, pointerType: 'mouse' }),
    browserEscape: () => set(null), // the browser itself lets go
    locked: () => doc.pointerLockElement === canvas,
  })
}
const settle = () => new Promise((r) => setTimeout(r, 300))

// How browsers treat the Escape that ends a lock.
const browsers = {
  'keeps the key': (p) => p.browserEscape(),
  'passes it on after the unlock': (p) => (p.browserEscape(), p.key()),
  'passes it on before the unlock': (p) => (p.key(), p.browserEscape()),
  'passes it on and repeats while held': (p) => (p.browserEscape(), p.key(), p.key('Escape', { repeat: true })),
}
for (const [name, escape] of Object.entries(browsers)) {
  test(`click takes the camera, Escape frees it, the next Escape opens the menu (browser ${name})`, async () => {
    const p = await page()
    p.click()
    assert.ok(p.locked())
    escape(p)
    assert.ok(!p.locked())
    assert.equal(p.menus, 0, 'the first Escape only frees the cursor')
    await settle()
    p.key()
    assert.equal(p.menus, 1)
  })
}
test('after the portal menu a click takes the camera again, though the SDK never says the menu closed', async () => {
  const p = await page()
  p.click()
  p.browserEscape()
  await settle()
  p.key()
  p.input.releaseLock() // pointer_lock_changed: false
  p.click()
  assert.ok(p.locked())
})
test('a lock that lands after Escape opened the menu is given back', async () => {
  const p = await page()
  p.slow = true
  p.click()
  p.key()
  assert.equal(p.menus, 1)
  p.late()
  assert.ok(!p.locked())
})
test('a game window frees the cursor and Escape closes it at once, without the menu', async () => {
  const p = await page()
  p.click()
  p.open = true
  p.input.releaseLock()
  assert.ok(!p.locked())
  p.key()
  assert.equal(p.open, false)
  assert.equal(p.menus, 0)
  p.key()
  assert.equal(p.menus, 1)
})
test('no key stays down behind the menu', async () => {
  const p = await page()
  p.key('KeyW')
  assert.equal(p.input.inputState.move.z, 1)
  p.key()
  assert.equal(p.input.inputState.move.z, 0)
})
