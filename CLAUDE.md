# Be an Ant (client)

Multiplayer ant colony game: find food, carry it home, level the nest, hatch ants, and travel through 14 zones from the nest yard to the fridge and its Royal Feast. Vanilla Three.js + Vite + Rapier + `@colyseus/sdk`. Everything (models, textures, sounds, music, icons) is made in code; the only model file is Bloxity's base rig `public/avatars/player.glb`.

- Server: `../Be-an-ant-backend` (its own CLAUDE.md). Bloxity status table: `docs/BLOXITY_FEATURES.md`. Game facts for Bloxity: `BLOXITY_CODE_METADATA.md`.
- `npm run dev` plays offline. `?server=ws://localhost:2567&as=kim` plays on a local server as test account "kim". `?online` asks the real matchmaker.
- `npm test` rules and simulation. `npm run economy` prints how fast three kinds of player progress. `npm run build`.
- **After any change in `src/game/` run `npm run sync`**: the server has its own copy and its tests fail while they differ. If a rule changed on purpose, run `node scripts/make-cases.mjs` first and read the diff of `test/rules-cases.json`.

## Rules that must hold
- No Gems, Robux or any premium currency. Everything costs Cookies. Videos never give lifting power.
- The server decides everything; the client only asks and guesses ahead. Offline progress stays in this browser and is never sent to the server.
- The middle 60% of the screen holds no permanent HUD. Nothing goes under Bloxity's areas (`bloxity.onReservedAreas`). Never draw what Bloxity draws. Never bind P or Enter.
- Every action works by touch at 360x640, 375x812 and 812x375. Targets are at least 44 px.
- One Escape does one thing (`input.js`): cursor taken -> only gives it back; else closes our window; else opens Bloxity's menu. A click on the world always takes the cursor; never wait for the portal to allow it (the SDK does not report its menu closing). `test/input-lock.test.mjs`.
- Every SDK call goes through `src/bloxity.js` and may not throw. Bloxity addresses come only from `environment()`.
- Budgets: phone under 100 draw calls and 150k triangles, desktop under 200 and 500k, with 6 players of 100 ants. Last measured 2026-12-29 (emulated, `T.measure()`): phone 54-75 calls and 76k-148k (the yard is the tightest), desktop 90-118 calls and up to 448k with the automatic quality step. Phones draw light nests beyond 40 m (`buildFarMound`).

## Where things are (`src/`)
- `game/` pure rules, no Three.js: `data.js` (costs, quests, shop, `AREAS`), `zones.js` (zones, gates), `foods.js`, `ants.js`, `foes.js`, `items.js`, `rules.js` and `journey.js` (functions over a save), `terrain.js` (`groundAt`), `sim.js` (one room with several zones, authoritative; its header lists all messages), `route.js` (the way a team walks to a nest or Burrow). Lifting counts kg of the chosen lifters (`pickCrew`), plain ants first. Food goes home by a team of followers alone (`hauls`, paid on arrival) or in the player's hands (`loads`); `liftPlan()` in `rules.js` decides, for client and server alike.
- `net/`: `local.js` (sim in the page), `remote.js` (Colyseus room, reconnects), `session.js` (which one, and switching).
- `client.js`: messages to views, what can be done here (`findAction`), instant reactions, `S.pending` = lifts not yet confirmed. `players.js`: one player as drawn, smooth remote movement on the sender's clock; what others are busy with (lifting, fighting, opening a gate) travels as `DOING` bits in the pose flags. What the camera does not see is not posed or drawn (`swarm.sees`). `main.js`: boot order, settings, loop, dev tools.
- `ant/`: `model.js` (three body versions), `look.js` (Bloxity look -> head geometry + one texture + portrait), `hero.js` (skinned player ant), `colony.js` (follower steering), `swarm.js` (instanced drawing), `materials.js`.
- The journey: `journey.js` (gates, fights, eggs, hazards, arrow), `scenes.js` (films), `area.js` (the zone shown now), `foes/`, `ant/special.js` (40 ants, one draw call), `food/larder.js`, `ui/pages.js` (My Ants, Backpack, Quests, Burrow map).
- `world/`: `zone.js` (builds and frees a zone), `props.js`, `patterns.js`, `geo.js` (geometry toolkit, `setDetail` for phones), `materials.js` (wind, cloud shadows, scenery dissolving in front of the player), `ground.js`, `garden.js`, `plants.js`, `mound.js` (nest by level), `plots.js`, `treat.js`.
- `food/`, `fx/` (particles, flying Cookies, arrow, life and weather), `audio/` (`synth.js` effects, `music.worker.js` music, `audio.js` engine), `ui/` (HUD, windows, labels, videos, icons, thumbnails).
- `config.js`: all client tunables. `quality.js` lowers detail when the frame rate stays low.

## Testing by hand
- `__game` in the console (dev): `cheat({ cookies: 1e6 })`, `teleport(x, z)`, `await go(x, z)`, `await use(seconds)`. `?bots=5&botants=100` adds dev-only neighbours. F3 or `?debug` shows FPS, draw calls, triangles, ants and sounds.
- Hot reload is off on purpose (`vite.config.js`): it left two copies of modules running.
- `?tour` adds `window.T`: `T.strong(level)`, `await T.zone('pond')`, `T.fight()`, `T.feast()`, `T.layout()` (HUD overlaps), `T.measure()`, `T.changes()`.
- Another zone: one entry in `game/zones.js`, its foods in `foods.js`, a `LINKS` entry; new prop kinds go into `world/props.js`. `test/journey-map.test.mjs` checks that everything in it can be reached.
- Balance: `npm run economy` prints the table, `test/economy.test.mjs` fails when the very good player needs under 20 hours. Not built: Golden Queen (needs the owner's yes).
