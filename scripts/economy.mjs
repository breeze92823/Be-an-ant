// Prints how fast three kinds of player get through the journey: `npm run economy`. Tune game/, run again.
// Each player runs in a thread of its own.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { PLAYERS, TARGETS, play } from './economy-model.mjs'

if (!isMainThread) parentPort.postMessage(play(workerData.kind, workerData))
else {
  const seeds = [77, 1234, 9001]
  const run = (kind, seed) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { kind, seed } }).once('message', ok).once('error', no))
  const kinds = Object.keys(PLAYERS)
  const runs = Object.fromEntries(await Promise.all(kinds.map(async (k) => [k, await Promise.all(seeds.map((s) => run(k, s)))])))
  const mid = (list) => {
    const v = list.map((x) => x ?? Infinity).sort((a, b) => a - b)
    return v[v.length >> 1]
  }
  const fmt = (h) => (!Number.isFinite(h) ? '-' : h < 1 ? `${Math.round(h * 60)}m` : `${h.toFixed(1)}h`)
  console.log(`${'reaches'.padEnd(14)}${'target'.padStart(9)}${kinds.map((k) => k.padStart(10)).join('')}`)
  for (const z of Object.keys(TARGETS)) console.log(z.padEnd(14) + fmt(TARGETS[z]).padStart(9) + kinds.map((k) => fmt(mid(runs[k].map((r) => r.marks[z]))).padStart(10)).join(''))
  for (const m of ['level 5', 'level 10', '50 ants', 'level 25', '100 ants']) console.log(m.padEnd(23) + kinds.map((k) => fmt(mid(runs[k].map((r) => r.marks[m]))).padStart(10)).join(''))
  const row = (name, f) => console.log(name.padEnd(23) + kinds.map((k) => String(f(runs[k][0])).padStart(10)).join(''))
  row('longest gap, 1st hour', (r) => `${r.gapEarly.toFixed(1)}m`)
  row('longest gap, later', (r) => `${r.gapLate.toFixed(0)}m`)
  row('  ... at', (r) => fmt(r.gapLateAt))
  row('away part of Cookies', (r) => `${(r.awayPart * 100).toFixed(1)}%`)
  row('level at the end', (r) => r.level)
  row('power at the end', (r) => r.power)
  row('eggs', (r) => r.eggs)
  row('days', (r) => r.days)
}
