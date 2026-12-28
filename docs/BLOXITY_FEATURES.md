# Bloxity features: where each one stands

Read from docs.bloxity.io and hosting.bloxity.io/docs on 2026-12-28. "Mock" = checked in Chrome against a stand-in SDK that records calls. "Server test" = `npm test` in the backend against a fake Bloxity API. **Live** = can only be confirmed on the real Bloxity page; nothing has been deployed yet.

| Feature | State | How it was tested | Missing, or still to check live |
|---|---|---|---|
| SDK by script tag, `init` once | Done | Mock; game also plays with the SDK blocked | |
| Environments (prod, stage, local) | Done | Mock returned stage hosts and they were used | Live: stage needs its own token |
| Loading steps, `loadingEnd` once, `gameplayStart` | Done | Mock call order | Live: overlay lifts |
| Settings (volume, music, graphics, camera, FPS) | Done | Mock changed volume, graphics, FPS | |
| Auth and server identity (token verify) | Done | Server test: good, forged and unreachable | Live: a real token |
| Guest progress (`carriedFrom`) | Done | Server test: copied once, never over progress | Live |
| Sign-in while playing (rejoin same room) | Partly | Code path only | Live: needs a real sign-in |
| Avatar: character kit, manual fallback, custom characters | Partly | Default head and base rig tested | Live: kit, hats, hair, masks and uploaded characters were never loaded with real items. Only head items show; an ant has no torso |
| Emotes | Partly | A made-up clip played; ids relayed by the server | Live: real clips. Arms are shown by the front legs |
| Chat bubbles | Done | Mock message shown over the ant | Live: other players' messages |
| Player events, Escape opens the menu | Done | Mock | |
| Reserved areas | Done | Overlap test at 5 screen sizes | Live: the real rectangles |
| Matchmaker, new client per resolve, retry 60 s | Done | Mock resolve to a local server; server killed and restarted | Live |
| Open Rooms, `?roomId=`, `updateRoom`, join toasts | Partly | `updateRoom` seen in mock | Live: directory and joining by id |
| Party play, play with friends | Partly | Rules followed (script tag, maxClients 6) | Live |
| Ad breaks | Done | Mock: controls and sound stop, both come back by themselves | Live |
| Screen ads (`panel`, `gameplay`) | Done | Mock call order, sides skipped | Live |
| Rewarded ads, checked by the server | Done | Server test: wrong item, wrong player, invalid token refused | Live: a real token |
| Video items and popup offer | Done | Mock list, order, price, cooldown; server test | Live: popup timing |
| Leaderboards | Done | Server test of what is sent | Live: boards appear |
| Profile stats | Done | Server test | Live |
| Game Ribbons | Done | Server test: owned, awarded, old saves | Live. Approve the icons before the first deploy: keys are permanent |
| Event knobs | Done | Ranges enforced in server test; look knobs seen at both ends | Live: declaring them |
| CrazyGames | Partly | Same build; P is never bound, no fullscreen button | Live QA tool |
| Room reporter, `/health`, `roomSize` | Done | `/health` tested; reporter is Bloxity's own file | Live |
| Deploy to prod and stage | Partly | Workflow files parse | Live: never run |
| Gems, Game Store | Not done | | Project rule |
| Death screen, revive | Not done | | The player can not die |
| Walk animations | Not done | | Six legs |
| Login, invite, avatar editor, friends buttons | Not done | | Bloxity draws them |

What the docs changed against the build prompt: the character kit is now the preferred way to draw a look; `fogDensity` runs from 0 to 1 with 0 as normal; deploys go to stage as well as production; `roomSize` is confirmed over `seatCap`.
