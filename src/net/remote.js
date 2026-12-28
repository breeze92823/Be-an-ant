// The real garden: a Colyseus room found through Bloxity's matchmaker. Same messages as net/local.js.
import { Client } from '@colyseus/sdk'
import * as bloxity from '../bloxity.js'
import { DEV_SERVER, NET, ROOM_NAME } from '../config.js'

const CONSENTED = 4000
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000))
// `npm run dev` plays offline unless told otherwise: ?server=ws://localhost:2567, or ?online for the matchmaker.
export const canGoOnline = () => !!DEV_SERVER || ((!import.meta.env.DEV || new URLSearchParams(location.search).has('online')) && bloxity.canResolveServer())

// Where to play, asked anew for every attempt (each address belongs to one pod).
async function findServer() {
  if (DEV_SERVER) return { endpoint: DEV_SERVER, relay: '' }
  const { endpoint, relayRoomId } = await bloxity.resolveServerEndpoint()
  return { endpoint, relay: relayRoomId }
}

// One attempt. `target` = "relay~room" or a bare room id to join first (a friend's room, or the one we were in).
async function attempt(options, target) {
  if (target) {
    try {
      const at = DEV_SERVER ? { endpoint: DEV_SERVER, roomId: target.split('~').pop(), relayRoomId: '' } : await bloxity.locateRoom(target)
      if (at) return { room: await new Client(at.endpoint).joinById(at.roomId, options), relay: at.relayRoomId }
    } catch {
      // Gone or full: any garden will do.
    }
  }
  const { endpoint, relay } = await findServer()
  return { room: await new Client(endpoint).joinOrCreate(ROOM_NAME, options), relay }
}

// cb: { options() -> { token, name, look }, onMessage(type, msg), onOpen(link), onDown(), onReplaced() }
// Keeps trying for `forever ? always : NET.retryFor` seconds; rejects when it gives up the first time.
export async function connectRemote(cb, { target = '' } = {}) {
  let closed = false
  let room = null
  let relay = ''
  let where = target

  async function open(limit) {
    const until = performance.now() + limit * 1000
    let pause = NET.retryMin
    for (;;) {
      if (closed) return false
      try {
        const got = await attempt(cb.options(), where)
        if (closed) {
          got.room.leave(true)
          return false
        }
        use(got)
        return true
      } catch (err) {
        console.info('[net]', err?.message ?? err)
        if (performance.now() + pause * 1000 > until) return false
        await wait(pause)
        pause = Math.min(NET.retryMax, pause * 2)
      }
    }
  }

  function use(got) {
    room = got.room
    relay = got.relay
    const mine = room
    where = relay ? `${relay}~${room.roomId}` : room.roomId
    room.reconnection.maxRetries = 12
    room.reconnection.maxDelay = 2500
    room.onMessage('*', (type, msg) => mine === room && cb.onMessage(type, msg))
    room.onDrop(() => cb.onDown())
    room.onReconnect(() => cb.onOpen(link))
    room.onLeave(async (code, reason) => {
      if (mine !== room || closed) return
      if (code === CONSENTED && reason === 'elsewhere') return cb.onReplaced()
      // The seat is gone: back to the same garden if it still exists, else to another.
      cb.onDown()
      if (!(await open(NET.retryFor)) && !closed) cb.onLost()
    })
    room.send('hello')
    bloxity.updateRoom(where)
    cb.onOpen(link)
  }

  const link = {
    mode: 'online',
    send(type, msg) {
      if (room?.connection?.isOpen) room.send(type, msg)
    },
    // A sign-in while playing: the same garden again, as the new account.
    async rejoin() {
      const old = room
      room = null
      await old?.leave(true).catch(() => {})
      cb.onDown()
      if (!(await open(NET.retryFor)) && !closed) cb.onLost()
    },
    close() {
      closed = true
      bloxity.updateRoom('')
      room?.leave(true).catch(() => {})
    },
  }
  if (!(await open(NET.retryFor))) throw new Error('no server')
  return link
}
