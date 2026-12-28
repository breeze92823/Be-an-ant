// Which garden we are in: the real server when there is one, the offline garden when not. The game goes on
// through every change; only the link behind it is swapped.
import * as bloxity from '../bloxity.js'
import { NET } from '../config.js'
import { localLook } from '../ant/look.js'
import { connectLocal } from './local.js'
import { canGoOnline, connectRemote } from './remote.js'

// Dev only: ?as=kim plays as the local test account "kim" (the server accepts such names only outside production).
const testName = import.meta.env.DEV ? new URLSearchParams(location.search).get('as') : null
const myToken = () => (testName ? `dev:${testName}` : bloxity.getToken())
const myName = () => testName ?? bloxity.displayName()
const myLook = () => bloxity.currentLook() || localLook(0)

// ui: { status(text | ''), say(html, tone) }; onSim: dev tools for the offline garden
export async function startSession({ client, ui, onSim }) {
  let local = null
  let remote = null
  let token = ''

  function playOffline() {
    if (local) return
    local = connectLocal({ name: myName(), look: myLook(), onMessage: (type, msg) => client.receive(type, msg), onSim })
    client.attach(local)
  }
  function stopOffline() {
    local?.close()
    local = null
  }

  bloxity.onLookChanged(() => client.send('look', { look: myLook() }))
  // Signing in or out while playing: the same garden again, as that player.
  bloxity.onAuth(() => {
    const now = myToken()
    if (remote && now !== token) remote.rejoin()
    else client.send('look', { look: myLook() })
  })

  bloxity.loadingStep('Finding a garden')
  await bloxity.authReady()
  if (!canGoOnline()) return playOffline()

  const slow = setTimeout(() => {
    playOffline()
    ui.status('Waking up the garden server...')
  }, NET.offlineAfter * 1000)
  const lost = () => {
    remote?.close()
    remote = null
    ui.status('')
    playOffline()
    ui.say('No connection: practice garden. Your real nest is safe.', 'bad')
  }
  try {
    await connectRemote(
      {
        options: () => ({ token: (token = myToken()), name: myName(), look: myLook() }),
        onMessage: (type, msg) => client.receive(type, msg),
        onOpen(link) {
          clearTimeout(slow)
          const practised = !!local
          stopOffline()
          remote = link
          client.attach(link)
          ui.status('')
          if (practised) ui.say('Connected: this is your real nest!', 'good')
        },
        onDown: () => ui.status('Connection lost. Reconnecting...'),
        onLost: lost,
        onReplaced() {
          ui.status('You are playing in another window')
          client.attach(null)
        },
      },
      { target: bloxity.launchRoomId() },
    )
  } catch {
    clearTimeout(slow)
    lost()
  }
}
