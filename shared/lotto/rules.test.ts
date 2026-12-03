import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeCommand } from './audit.ts'
import { applyDrawCommand, DrawForbiddenError, initialDraw, normalizeDraw, type Draw } from './state.ts'

const admin = { username: 'boss', role: 'admin' as const }
const user = { username: 'staff', role: 'user' as const }
const bet = (id: string, number = '12') => ({ id, number, topAmount: 20, bottomAmount: 10, customer: 'พี่เอ', createdAt: 1 })
const addBets = (...rows: ReturnType<typeof bet>[]) => ({ type: 'patch', patch: { bets: { add: rows, remove: [] } } })

test('users cannot reset, change settings or open/close betting', () => {
  const draw = initialDraw()
  assert.throws(() => applyDrawCommand(draw, { type: 'reset' }, user), DrawForbiddenError)
  assert.throws(() => applyDrawCommand(draw, { type: 'patch', patch: { settings: draw.settings } }, user), DrawForbiddenError)
  assert.throws(() => applyDrawCommand(draw, { type: 'patch', patch: { closed: true } }, user), DrawForbiddenError)
  assert.equal(applyDrawCommand(draw, { type: 'patch', patch: { closed: true } }, admin).closed, true)
  assert.equal(applyDrawCommand(draw, addBets(bet('a')), user).bets.length, 1)
})

test('closed draws reject bet changes but still accept results and layoffs', () => {
  const closed = { ...initialDraw(), closed: true, bets: [{ ...bet('a') }] }
  assert.throws(() => applyDrawCommand(closed, addBets(bet('b')), admin), /ปิดรับโพยแล้ว/)
  assert.throws(() => applyDrawCommand(closed, { type: 'patch', patch: { bets: { add: [], remove: ['a'] } } }, admin), /ปิดรับโพยแล้ว/)
  assert.equal(applyDrawCommand(closed, { type: 'patch', patch: { winTop: '12' } }, user).winTop, '12')
  const layoff = { id: 'l1', number: '12', topAmount: 5, bottomAmount: 0 }
  assert.equal(applyDrawCommand(closed, { type: 'patch', patch: { layoffs: { add: [layoff], remove: [] } } }, user).layoffs.length, 1)
})

test('createdBy is stamped by the server and cannot be spoofed', () => {
  const next = applyDrawCommand(initialDraw(), addBets({ ...bet('a'), createdBy: 'someone-else' } as ReturnType<typeof bet>), user)
  assert.equal(next.bets[0]?.createdBy, 'staff')
})

test('older stored draws without `closed` normalize to open', () => {
  const legacy = { ...initialDraw() } as Partial<Draw>
  delete legacy.closed
  assert.equal(normalizeDraw(legacy as Draw).closed, false)
})

test('audit describes adds, removals, results, settings and reset', () => {
  const prev = { ...initialDraw(), bets: [bet('a'), bet('b', '34')] }
  const command = { type: 'patch', patch: { bets: { add: [bet('c', '56')], remove: ['b'] }, winTop: '34' } }
  const next = applyDrawCommand(prev, command, admin)
  const actions = describeCommand(prev, next, command).map(e => e.action)
  assert.deepEqual(actions, ['bet.add', 'bet.remove', 'result'])
  assert.match(describeCommand(prev, next, command)[1]!.detail, /34=20×10 \(พี่เอ\)/)

  const ratePatch = { type: 'patch', patch: { settings: { ...prev.settings, rateTop: 85 } } }
  const rated = applyDrawCommand(prev, ratePatch, admin)
  assert.deepEqual(describeCommand(prev, rated, ratePatch), [{ action: 'settings', detail: 'อัตราจ่ายบน 90 → 85' }])

  const reset = describeCommand(prev, initialDraw(), { type: 'reset' })
  assert.equal(reset[0]?.action, 'draw.reset')
})

test('coalesced settings keep the first "before" value per label', async () => {
  const { mergeDetail } = await import('./audit.ts')
  assert.equal(mergeDetail('settings', 'ส่วนลดลูกค้า % 0 → 10', 'อัตราจ่ายบน 90 → 85'), 'ส่วนลดลูกค้า % 0 → 10 · อัตราจ่ายบน 90 → 85')
  assert.equal(mergeDetail('settings', 'อัตราจ่ายบน 90 → 8', 'อัตราจ่ายบน 8 → 85'), 'อัตราจ่ายบน 90 → 85')
  assert.equal(mergeDetail('settings', 'เลขจ่ายครึ่ง: 29', 'เลขจ่ายครึ่ง: 29, 41'), 'เลขจ่ายครึ่ง: 29, 41')
  assert.equal(mergeDetail('result', 'ผล 1 · บน - · ล่าง -', 'ผล 12 · บน - · ล่าง -'), 'ผล 12 · บน - · ล่าง -')
})

test('amounts above MAX_AMOUNT are rejected (sums stay finite)', async () => {
  const { MAX_AMOUNT } = await import('./state.ts')
  const draw = initialDraw()
  assert.equal(applyDrawCommand(draw, addBets({ ...bet('ok'), topAmount: MAX_AMOUNT })).bets.length, 1)
  assert.throws(() => applyDrawCommand(draw, addBets({ ...bet('big'), topAmount: MAX_AMOUNT + 1 })), TypeError)
  assert.throws(() => applyDrawCommand(draw, addBets({ ...bet('huge'), topAmount: 1e308 })), TypeError)
  assert.throws(() => applyDrawCommand(draw, { type: 'patch', patch: { settings: { ...draw.settings, rateTop: 1e12 } } }), TypeError)
})
