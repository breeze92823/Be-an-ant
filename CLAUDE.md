# Be an Ant (client)

Multiplayer ant colony game: find food in a giant garden, carry it home, level the nest, hatch ants. Vanilla Three.js + Vite + Rapier + `@colyseus/sdk`. Everything (models, textures, sounds, music, icons) is made in code; the only model file is Bloxity's base rig `public/avatars/player.glb`.

- Server: `../Be-an-ant-backend` (its own CLAUDE.md). Bloxity status table: `docs/BLOXITY_FEATURES.md`. Game facts for Bloxity: `BLOXITY_CODE_METADATA.md`.
- `npm run dev` plays offline. `?server=ws://localhost:2567&as=kim` plays on a local server as test account "kim". `?online` asks the real matchmaker.
- `npm test` rules and simulation. `npm run economy` prints how fast three kinds of player progress. `npm run build`.
- **After any change in `src/game/` run `npm run sync`**: the server has its own copy and its tests fail while they differ. If a rule changed on purpose, run `node scripts/make-cases.mjs` first and read the diff of `test/rules-cases.json`.

## Rules that must hold
- No Gems, Robux or any premium currency. Everything costs Cookies. Videos never give lifting power.
- The server decides everything; the client only asks and guesses ahead. Offline progress stays in this browser and is never sent to the server.
- The middle 60% of the screen holds no permanent HUD. Nothing goes under Bloxity's areas (`bloxity.onReservedAreas`). Never draw what Bloxity draws. Never bind P or Enter.
- Every action works by touch at 360x640, 375x812 and 812x375. Targets are at least 44 px.
- Every SDK call goes through `src/bloxity.js` and may not throw. Bloxity addresses come only from `environment()`.
- Budgets: phone under 100 draw calls and 150k triangles, desktop under 200 and 500k, with 6 players of 100 ants. Last measured 2026-12-29: phone 68-83 calls and 112k-146k, so there is little room left. Phones draw light nests beyond 40 m (`buildFarMound`).

## Where things are (`src/`)
- `game/` pure rules, no Three.js: `data.js` (every number: food, costs, quests, shop, `AREAS`), `rules.js` (functions over a save), `sim.js` (one garden, authoritative; its header lists all messages), `route.js` (the way a team walks home). Food goes home by a team of followers alone (`hauls`, paid on arrival) or in the player's hands (`loads`); `liftPlan()` in `rules.js` decides, for client and server alike.
- `net/`: `local.js` (sim in the page), `remote.js` (Colyseus room, reconnects), `session.js` (which one, and switching).
- `client.js`: messages to views, what can be done here (`findAction`), instant reactions, `S.pending` = lifts not yet confirmed. `players.js`: one player as drawn, smooth remote movement on the sender's clock. `main.js`: boot order, settings, loop, dev tools.
- `ant/`: `model.js` (three body versions), `look.js` (Bloxity look -> head geometry + one texture + portrait), `hero.js` (skinned player ant), `colony.js` (follower steering), `swarm.js` (instanced drawing), `materials.js`.
- `world/`: `geo.js` (geometry toolkit, `setDetail` for phones), `materials.js` (wind, cloud shadows, scenery dissolving in front of the player), `ground.js`, `garden.js`, `plants.js`, `mound.js` (nest by level), `plots.js`, `treat.js`.
- `food/`, `fx/` (particles, flying Cookies, arrow, life and weather), `audio/` (`synth.js` effects, `music.worker.js` music, `audio.js` engine), `ui/` (HUD, windows, labels, videos, icons, thumbnails).
- `config.js`: all client tunables. `quality.js` lowers detail when the frame rate stays low.

## Testing by hand
- `__game` in the console (dev): `cheat({ cookies: 1e6 })`, `teleport(x, z)`, `await go(x, z)`, `await use(seconds)`. `?bots=5&botants=100` adds dev-only neighbours. F3 or `?debug` shows FPS, draw calls, triangles, ants and sounds.
- Hot reload is off on purpose (`vite.config.js`): it left two copies of modules running.
- Another area later: add it to `AREAS` in `game/data.js`; `world/garden.js` draws the kinds of props listed there.
