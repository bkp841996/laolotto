/// <reference types="node" />
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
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

const migrate = (db: DatabaseSync) => {
  const dir = new URL('../migrations/', import.meta.url)
  for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(file, dir), 'utf8'))
}

test('all migrations apply in order and keep the Lao draw when moving to per-lottery rows', () => {
  const db = new DatabaseSync(':memory:')
  try {
    const dir = new URL('../migrations/', import.meta.url)
    const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
    for (const file of files.filter(f => f < '0005')) db.exec(readFileSync(new URL(file, dir), 'utf8'))
    const legacy = { ...initialDraw(), bets: [firstBet] }
    db.prepare('INSERT INTO draw (id, version, state) VALUES (1, 7, ?)').run(JSON.stringify(legacy))
    db.prepare("INSERT INTO audit_log (at, username, action, detail) VALUES (1, 'a', 'bet.add', 'x'), (2, 'a', 'auth.login', 'y')").run()
    for (const file of files.filter(f => f >= '0005')) db.exec(readFileSync(new URL(file, dir), 'utf8'))

    const row = db.prepare("SELECT version, state FROM draws WHERE lottery = 'lao'").get() as { version: number, state: string }
    assert.equal(row.version, 7)
    assert.deepEqual(JSON.parse(row.state), legacy)
    const audit = db.prepare('SELECT action, lottery FROM audit_log ORDER BY id').all() as { action: string, lottery: string | null }[]
    assert.deepEqual(audit.map(a => [a.action, a.lottery]), [['bet.add', 'lao'], ['auth.login', null]])
    assert.throws(() => db.prepare("INSERT INTO draws (lottery, version, state) VALUES ('mega', 0, '{}')").run(), /CHECK/)
  } finally {
    db.close()
  }
})

test('the persisted version prevents a second writer from replacing the first update', () => {
  const db = new DatabaseSync(':memory:')
  try {
    migrate(db)
    db.prepare("INSERT INTO draws (lottery, version, state) VALUES ('lao', 0, ?), ('thai', 0, '{}')").run(JSON.stringify(initialDraw()))
    const update = db.prepare("UPDATE draws SET version = version + 1, state = ? WHERE lottery = 'lao' AND version = ?")
    const accepted = { ...initialDraw(), bets: [firstBet] }

    assert.equal(update.run(JSON.stringify(accepted), 0).changes, 1)
    assert.equal(update.run(JSON.stringify(initialDraw()), 0).changes, 0)
    const row = db.prepare("SELECT version, state FROM draws WHERE lottery = 'lao'").get() as { version: number, state: string }
    assert.equal(row.version, 1)
    assert.deepEqual(JSON.parse(row.state), accepted)
    const thai = db.prepare("SELECT version FROM draws WHERE lottery = 'thai'").get() as { version: number }
    assert.equal(thai.version, 0, 'the other lottery is untouched')
  } finally {
    db.close()
  }
})
