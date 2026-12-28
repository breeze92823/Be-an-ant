// Prints how many triangles each kind of model has (dev tool): node scripts/tris.mjs
import * as P from '../src/world/plants.js'
import { triangles } from '../src/world/geo.js'
import { buildMound, buildNest, buildEgg } from '../src/world/mound.js'
import { foodGeometry } from '../src/food/models.js'
import { buildHeroBody, buildFarBody } from '../src/ant/model.js'
import { FOOD_IDS } from '../src/game/data.js'
const t = (n, g) => console.log(n.padEnd(14), Math.round(triangles(g)))
t('clump', P.grassClump(1, 5)); t('flower', P.giantFlower('pink', 1, 3)); t('trunk', P.trunk(9, 1)); t('canopy', P.canopy(26, 1)); t('toadstool', P.toadstool(2, '#f00')); t('clover', P.clover(1, 1))
for (const l of [1, 3, 5, 10, 15, 20, 25]) t('mound ' + l, buildMound(l, 5))
t('nest', buildNest()); t('egg', buildEgg()); t('hero', buildHeroBody()); t('far ant', buildFarBody())
for (const f of FOOD_IDS) t(f, foodGeometry(f))
