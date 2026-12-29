// Copies the pure game rules (and their shared test cases) to the server. `npm run sync` after every change in
// src/game or test/rules-cases.json; the server's tests fail while the copies differ.
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const here = fileURLToPath(new URL('..', import.meta.url))
const server = join(here, '..', 'Be-an-ant-backend')
mkdirSync(join(server, 'src', 'game'), { recursive: true })
for (const f of readdirSync(join(here, 'src', 'game'))) if (f.endsWith('.js')) copyFileSync(join(here, 'src', 'game', f), join(server, 'src', 'game', f))
// A file that is gone here goes there too.
const mine = new Set(readdirSync(join(here, 'src', 'game')))
for (const f of readdirSync(join(server, 'src', 'game'))) if (f.endsWith('.js') && !mine.has(f)) rmSync(join(server, 'src', 'game', f))
for (const f of ['rules-cases.json', 'run-cases.mjs']) copyFileSync(join(here, 'test', f), join(server, 'test', f))
console.log('rules copied to', server)
