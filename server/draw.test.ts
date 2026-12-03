/// <reference types="node" />
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { applyDrawCommand, drawPatch, initialDraw } from '../shared/lotto/state.ts'

const firstBet = {
  id: 'first', number: '00', topAmount: 20, bottomAmount: 30, customer: 'พี่เอ', createdAt: 1
}

test('imports valid entries together and rejects invalid entries without modifying the current draw', () => {
  const current = initialDraw()
  const invalid = { ...firstBet, id: 'second', topAmount: -1 }
  const command = { type: 'patch', patch: { bets: { add: [firstBet, invalid], remove: [] } } }
  assert.throws(() => applyDrawCommand(current, command), TypeError)
  assert.deepEqual(current.bets, [])

  const desired = { ...current, bets: [firstBet] }
  const delta = drawPatch(current, desired)
  assert.deepEqual(delta, { bets: { add: [firstBet], remove: [] } })
  assert.deepEqual(applyDrawCommand(current, { type: 'patch', patch: delta }), desired)
})

test('reset removes current entries and results while retaining settings', () => {
  const draw = initialDraw()
  draw.settings.rateTop = 75
  draw.bets.push(firstBet)
  draw.layoffs.push({ id: 'layoff', number: '00', topAmount: 10, bottomAmount: 0 })
  draw.result4 = '1200'
  draw.winTop = '00'
  draw.winBottom = '12'

  assert.deepEqual(applyDrawCommand(draw, { type: 'reset' }), initialDraw(draw.settings))
})

test('the persisted version prevents a second writer from replacing the first update', () => {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'))
    db.prepare('INSERT INTO draw (id, version, state) VALUES (1, 0, ?)').run(JSON.stringify(initialDraw()))
    const update = db.prepare('UPDATE draw SET version = version + 1, state = ? WHERE id = 1 AND version = ?')
    const accepted = { ...initialDraw(), bets: [firstBet] }

    assert.equal(update.run(JSON.stringify(accepted), 0).changes, 1)
    assert.equal(update.run(JSON.stringify(initialDraw()), 0).changes, 0)
    const row = db.prepare('SELECT version, state FROM draw WHERE id = 1').get() as { version: number, state: string }
    assert.equal(row.version, 1)
    assert.deepEqual(JSON.parse(row.state), accepted)
  } finally {
    db.close()
  }
})
