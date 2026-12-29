// The length of the journey (section 8 of the build prompt): even a very good player needs 20 hours.
import assert from 'node:assert'
import { test } from 'node:test'
import { TARGETS, play } from '../scripts/economy-model.mjs'

test('a very good player needs at least 20 hours to the Royal Feast', () => {
  const r = play('strong', { seed: 77 })
  assert.ok(r.marks.feast >= 20, `${r.marks.feast} h`)
  assert.ok(r.awayPart <= 0.15)
})
test('an average player gets there in about 30 hours, zone after zone near the plan', () => {
  const r = play('average', { seed: 77 })
  assert.ok(r.marks.feast > 24 && r.marks.feast < 42, `${r.marks.feast} h`)
  for (const [z, h] of Object.entries(TARGETS)) assert.ok(r.marks[z] < h * 1.8 && r.marks[z] > h * 0.5, `${z}: ${r.marks[z]} h, planned ${h}`)
  assert.ok(r.awayPart <= 0.15, `away ${r.awayPart}`)
})
