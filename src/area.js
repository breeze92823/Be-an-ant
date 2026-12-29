// The zone the player is in right now, and how high its ground is.
import { AREAS, START_AREA } from './game/data.js'
import { groundAt } from './game/terrain.js'

export const here = { area: AREAS[START_AREA] }
export const ground = (x, z) => (here.area.terraces.length ? groundAt(here.area, x, z) : 0)
