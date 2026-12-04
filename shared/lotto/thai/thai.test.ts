import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calculateThaiBook, computeThaiAutoCut, expandThai, formatThaiLayoffSlip, parseThaiBulk,
  permutations, settleThaiDraw, thaiCustomerSlip, thaiWinners
} from './engine.ts'
import { DrawForbiddenError } from '../state.ts'
import { applyThaiCommand, DEFAULT_THAI_SETTINGS, initialThaiDraw, type ThaiBet, type ThaiDraw, type ThaiType } from './state.ts'

const bet = (id: string, type: ThaiType, number: string, amount = 10, customer = 'เอ'): ThaiBet =>
  ({ id, type, number, amount, customer, createdAt: 1 })

const sample = (): ThaiDraw => ({
  ...initialThaiDraw(),
  drawName: '16/12/2569',
  bets: [
    bet('a', 'top3', '123'), bet('b', 'tod3', '321'), bet('c', 'top2', '23'),
    bet('d', 'bottom2', '45'), bet('e', 'front3', '555'), bet('f', 'back3', '777')
  ],
  results: { first: '987123', front3: ['555', '111'], back3: ['000', '777'], bottom2: '45' }
})

test('expand: straight, reverse (6 กลับ), 2-digit sets', () => {
  assert.deepEqual(expandThai('123', 'single'), ['123'])
  assert.deepEqual(expandThai('123', 'reverse'), ['123', '132', '213', '231', '312', '321'])
  assert.deepEqual(expandThai('112', 'reverse'), ['112', '121', '211'])
  assert.deepEqual(expandThai('12', 'reverse'), ['12', '21'])
  assert.equal(expandThai('5', 'door19').length, 19)
  assert.equal(expandThai('', 'doubles').length, 10)
  assert.deepEqual(expandThai('1234', 'single'), [])
  assert.deepEqual(permutations('000'), ['000'])
})

test('bulk parser understands Thai formats', () => {
  const { parsed, errors } = parseThaiBulk(`123=50*20
12=100*50
456 บน 30 โต๊ด 10
789 หน้า 40 ท้าย 40
34 ล่าง 25
111-222 = 5
12 กลับ = 10
nonsense
123 ล่าง 10`)
  assert.deepEqual(errors.map(e => e.lineNo), [8, 9])
  const pick = (type: ThaiType, number: string) => parsed.filter(p => p.type === type && p.number === number).map(p => p.amount)
  assert.deepEqual(pick('top3', '123'), [50])
  assert.deepEqual(pick('tod3', '123'), [20])
  assert.deepEqual([pick('top2', '12'), pick('bottom2', '12')], [[100, 10], [50]])
  assert.deepEqual([pick('top3', '456'), pick('tod3', '456')], [[30], [10]])
  assert.deepEqual([pick('front3', '789'), pick('back3', '789')], [[40], [40]])
  assert.deepEqual(pick('bottom2', '34'), [25])
  assert.deepEqual([pick('top3', '111'), pick('top3', '222')], [[5], [5]])
  assert.deepEqual(pick('top2', '21'), [10])
})

test('risk: 3 ตัวบน, tod group and 2 ตัวบน share the first prize', () => {
  const draw = sample()
  const book = calculateThaiBook(draw.bets, draw.settings, draw.layoffs)
  const row = (n: string) => book.topRows.find(r => r.number === n)!
  assert.deepEqual([row('123').top3, row('123').tod3, row('123').top2, row('123').payout], [9000, 1500, 900, 11400])
  assert.deepEqual([row('321').payout, row('213').payout], [1500, 1500], 'tod pays for every permutation')
  assert.equal(book.totals.grossTotal, 60)
  assert.equal(book.totals.worstPayout, 11400 + 900 + 4500 + 4500)
  assert.equal(book.totals.bestPayout, 0)
})

test('half-rate numbers and layoffs reduce payouts', () => {
  const draw = sample()
  draw.settings.halfNumbers.top3 = ['123']
  draw.layoffs = [{ id: 'l1', type: 'bottom2', number: '45', amount: 4 }]
  const book = calculateThaiBook(draw.bets, draw.settings, draw.layoffs)
  assert.equal(book.topRows.find(r => r.number === '123')!.top3, 4500)
  assert.equal(book.rows.bottom2.find(r => r.number === '45')!.payout, 6 * 90)
  assert.equal(book.totals.netLayoffCost, 4)
})

test('settlement pays every type, tod includes exact match, front/back draw two numbers', () => {
  const draw = sample()
  draw.bets.push(bet('g', 'tod3', '123', 10, 'บี'), bet('h', 'front3', '111', 2, 'บี'))
  const s = settleThaiDraw(draw)!
  assert.deepEqual(s.winners, { top3: '123', top2: '23', front3: ['555', '111'], back3: ['000', '777'], bottom2: '45' })
  assert.deepEqual(s.payoutByType, { top3: 9000, tod3: 3000, front3: 4500 + 900, back3: 4500, top2: 900, bottom2: 900 })
  const b = s.customerBreakdown.find(c => c.customer === 'บี')!
  assert.deepEqual([b.winByType.tod3, b.winByType.front3, b.net], [1500, 900, 12])
  assert.equal(settleThaiDraw({ ...draw, results: { first: '', front3: ['', ''], back3: ['', ''], bottom2: '' } }), null)
  assert.deepEqual(thaiWinners({ first: '12', front3: ['1', ''], back3: ['', ''], bottom2: '4' }).top3, '')
})

test('auto-cut brings each type and tod group under its ceiling', () => {
  const settings = { ...DEFAULT_THAI_SETTINGS, budgets: { ...DEFAULT_THAI_SETTINGS.budgets, top3: 9000, tod3: 3000 } }
  const bets = [bet('a', 'top3', '123', 100), bet('b', 'tod3', '123', 10), bet('c', 'tod3', '321', 20)]
  const plan = computeThaiAutoCut(bets, settings)
  const cut = (type: ThaiType, n: string) => plan.items.find(i => i.type === type && i.number === n)?.cut ?? 0
  assert.equal(cut('top3', '123'), 90)
  assert.equal(cut('tod3', '321'), 10)
  assert.equal(cut('tod3', '123'), 0)
  const after = plan.projected
  assert.ok(after.rows.top3.find(r => r.number === '123')!.payout <= 9000)
  assert.ok((after.todGroup.get('123') ?? 0) <= 3000)
  assert.match(formatThaiLayoffSlip(plan.layoffs.map((l, i) => ({ ...l, id: `x${i}` }))).text, /3 ตัวบน: 123=90\n3 ตัวโต๊ด: 321=10/)
})

test('customer slip for LINE', () => {
  const slip = thaiCustomerSlip(sample(), 'เอ')
  assert.match(slip, /^สรุปยอด เอ · หวยไทย งวด 16\/12\/2569/)
  assert.match(slip, /3 ตัวบน: 123=10/)
  assert.match(slip, /ยอดแทง 60 ฿/)
  assert.match(slip, /เจ้ามือจ่าย 21,240 ฿/)
})

test('commands: validation, roles, closed draws, createdBy stamping', () => {
  const draw = initialThaiDraw()
  const admin = { username: 'boss', role: 'admin' as const }
  const user = { username: 'staff', role: 'user' as const }
  const add = (...rows: unknown[]) => ({ type: 'patch', patch: { bets: { add: rows, remove: [] } } })
  const next = applyThaiCommand(draw, add({ ...bet('a', 'top3', '123'), createdBy: 'fake' }), user)
  assert.equal(next.bets[0]?.createdBy, 'staff')
  assert.throws(() => applyThaiCommand(draw, add(bet('b', 'top3', '12')), user), TypeError, '3-digit type needs 3 digits')
  assert.throws(() => applyThaiCommand(draw, add(bet('c', 'bottom2', '123')), user), TypeError)
  assert.throws(() => applyThaiCommand(draw, add({ ...bet('d', 'top3', '123'), type: 'top4' }), user), TypeError)
  assert.throws(() => applyThaiCommand(draw, add({ ...bet('e', 'top3', '123'), amount: 2e9 }), user), TypeError)
  assert.throws(() => applyThaiCommand(draw, { type: 'reset' }, user), DrawForbiddenError)
  assert.throws(() => applyThaiCommand(draw, { type: 'patch', patch: { settings: draw.settings } }, user), DrawForbiddenError)
  const closed = applyThaiCommand(draw, { type: 'patch', patch: { closed: true } }, admin)
  assert.throws(() => applyThaiCommand(closed, add(bet('f', 'top3', '123')), admin), /ปิดรับโพยแล้ว/)
  const results = { first: '123456', front3: ['111', ''], back3: ['', ''], bottom2: '78' }
  assert.equal(applyThaiCommand(closed, { type: 'patch', patch: { results } }, user).results.first, '123456')
  assert.throws(() => applyThaiCommand(draw, { type: 'patch', patch: { results: { ...results, first: '1234567' } } }, user), TypeError)
  const half = { ...draw.settings, halfNumbers: { ...draw.settings.halfNumbers, top2: ['123'] } }
  assert.throws(() => applyThaiCommand(draw, { type: 'patch', patch: { settings: half } }, admin), TypeError, 'half numbers must match digits')
  assert.deepEqual(applyThaiCommand(next, { type: 'reset' }, admin).settings, draw.settings)
})

test('tod rule: exact match can be excluded (still pays permutations)', async () => {
  const { normalizeThaiDraw } = await import('./state.ts')
  const base = sample()
  const exactOff = { ...base, settings: { ...base.settings, todIncludesExact: false } }
  exactOff.bets = [bet('t', 'tod3', '123', 10)]
  const hitExact = settleThaiDraw({ ...exactOff, results: { ...exactOff.results, first: '000123' } })!
  assert.equal(hitExact.payoutByType.tod3, 0, 'exact match pays nothing when excluded')
  const hitPerm = settleThaiDraw({ ...exactOff, results: { ...exactOff.results, first: '000321' } })!
  assert.equal(hitPerm.payoutByType.tod3, 1500)
  const exactOn = settleThaiDraw({ ...exactOff, settings: base.settings, results: { ...exactOff.results, first: '000123' } })!
  assert.equal(exactOn.payoutByType.tod3, 1500, 'default rule still pays exact')

  const book = calculateThaiBook(exactOff.bets, exactOff.settings)
  assert.equal(book.topRows.find(r => r.number === '123')!.tod3, 0)
  assert.equal(book.topRows.find(r => r.number === '321')!.tod3, 1500)
  assert.equal(book.todRisk.get('123'), 1500)

  const legacy = { ...initialThaiDraw(), settings: { ...DEFAULT_THAI_SETTINGS } } as ThaiDraw
  delete (legacy.settings as Partial<typeof legacy.settings>).todIncludesExact
  assert.equal(normalizeThaiDraw(legacy).settings.todIncludesExact, true, 'older draws keep the original rule')
  const user = { username: 'staff', role: 'user' as const }
  assert.throws(() => applyThaiCommand(initialThaiDraw(), { type: 'patch', patch: { settings: exactOff.settings } }, user), DrawForbiddenError)
  assert.throws(() => applyThaiCommand(initialThaiDraw(), { type: 'patch', patch: { settings: { ...exactOff.settings, todIncludesExact: 'no' } } }), TypeError)
})
