---
gameSlug: be-an-ant
title: Be an Ant
clientDir: .
buildCommand: npm run build
distDir: dist
multiplayer: true
roomSize: 6
canDie: false
hasScore: true
rewards: true
videoItems: true
badges: true
store: false
notApplicable:
  death-screen: The player can not die. Falling or getting stuck only puts the ant back on its plot.
  revive: The player can not die.
  gems: Project rule. Everything is bought with Cookies earned by playing.
  store: Project rule, no premium currency.
  walks: Walk animations are for two-legged avatars; the player is a six-legged ant wearing the avatar's head.
---

# Be an Ant on Bloxity

- **Boards**: `cookies` (sum, weekly), `heaviest` (best), `nest` (best), sent by the server.
- **Stats**: nest level, ants, Cookies earned, food delivered, heaviest carry.
- **Ribbons**: `first-crumb`, `first-hatch` (common), `nest-10`, `team-lift` (uncommon), `index-full` (rare), `cheese-boss` (epic), `ants-100` (legendary). Pictures in `public/badges/`.
- **Rewarded ads**: `double-delivery`, `extra-spin`. **Video items**: `double-cookies` (1), `mystery-egg` (2), `firefly-trail` (4), `crystal-ant` (10, best). None of them changes lifting power.
- **Screens**: `panel` (Shop, Index, Rewards) and `gameplay`. Gameplay banners are not requested.
- **Event knobs**: coinsMultiplier, xpMultiplier, goldenFood, skyColor, fogColor, fogDensity, lightTint, lightIntensity, weather, timeOfDay, moveSpeed, gravity.

Keys and ids above are permanent once the server has declared them.

## Covers (made and uploaded by the developer)

| Cover | Size | Idea |
|---|---|---|
| Landscape | 1920 x 1080 | Low camera in the grass: the ant in front with a crowd of small ants behind it, a huge cheese slice held over their heads, the white fence and house behind |
| Square | 800 x 800 | The same ant and cheese, close up, mound and nest at one side |

Bloxity's check: a player-like head must be a **cube with sharp corners** and flat, pixel-style features. No orange or ginger hair, no smooth swept "bacon" hair, no rounded heads, no fingers, no sculpted shoes, no classic noob outfit. Ants, food and scenery are free. The game's own heads follow this already, so an in-game screenshot is a good base.
