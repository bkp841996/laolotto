import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as Engine from '../../shared/lotto/engine.ts'
import { initialDraw, type SavedBet } from '../../shared/lotto/state.ts'
import {
  applyRestriction, buildCsv, csvFileName, customerSummary, digitsOnly, filterBets,
  heatLevel, hitRestrictions, restrictionTags, riskRows, splitResult4
} from './draw-view.ts'

const bet = (id: string, number: string, top: number, bottom: number, customer = ''): SavedBet =>
  ({ id, number, topAmount: top, bottomAmount: bottom, customer, createdAt: 1 })

test('restrictions: half and closed exclude each other, sides accumulate, clear removes both', () => {
  const { settings } = initialDraw()
  applyRestriction(settings, '29', 'half', 'top')
  applyRestriction(settings, '29', 'half', 'bottom')
  assert.deepEqual(settings.halfNumbers['29'], { top: true, bottom: true })

  applyRestriction(settings, '29', 'closed', 'top')
  assert.equal(settings.halfNumbers['29'], undefined)
  assert.deepEqual(settings.closedNumbers['29'], { top: true, bottom: false })
  assert.deepEqual(restrictionTags(settings), [{ number: '29', kind: 'closed', label: 'ปิดรับ 29 (บน)' }])

  assert.deepEqual(hitRestrictions(['29', '30'], 10, 0, settings), { closed: ['29'], half: [] })
  assert.deepEqual(hitRestrictions(['29'], 0, 10, settings), { closed: [], half: [] })

  applyRestriction(settings, '29', 'clear', 'both')
  assert.deepEqual(restrictionTags(settings), [])
})

test('bet log filter: newest first, matches number or customer', () => {
  const bets = [bet('a', '12', 10, 0, 'พี่เอ'), bet('b', '34', 10, 0, 'Bee'), bet('c', '12', 5, 5)]
  assert.deepEqual(filterBets(bets, '').map(b => b.id), ['c', 'b', 'a'])
  assert.deepEqual(filterBets(bets, '12').map(b => b.id), ['c', 'a'])
  assert.deepEqual(filterBets(bets, 'bee').map(b => b.id), ['b'])
})

test('customer summary groups blank names and applies discount', () => {
  const rows = customerSummary([bet('a', '12', 100, 0, ''), bet('b', '34', 0, 50, ' '), bet('c', '56', 10, 0, 'เอ')], 10)
  assert.deepEqual(rows[0], { name: 'ลูกค้าทั่วไป', top: 100, bottom: 50, gross: 150, net: 135 })
  assert.equal(rows[1]?.name, 'เอ')
})

test('risk rows filter and sort; heat level flags losses', () => {
  const settings = { ...Engine.DEFAULT_SETTINGS, rateTop: 90, rateBottom: 90 }
  const book = Engine.calculateBook([bet('a', '12', 100, 0), bet('b', '34', 10, 0)], settings, [])
  const rows = riskRows(book, { onlyActive: true, onlyRisky: false, sort: 'maxPayout' })
  assert.deepEqual(rows.map(r => r.number), ['12', '34'])
  assert.deepEqual(riskRows(book, { onlyActive: true, onlyRisky: false, sort: 'number' }).map(r => r.number), ['12', '34'])
  assert.equal(riskRows(book, { onlyActive: false, onlyRisky: false, sort: 'number' }).length, 100)

  // 12 top pays 9000 vs 110 held → loss
  assert.equal(heatLevel(book.byNumber['12']!, book.totals), 'danger')
  assert.equal(heatLevel(book.byNumber['99']!, book.totals), 'empty')
})

test('csv skips untouched numbers and keeps leading zeros', () => {
  const book = Engine.calculateBook([bet('a', '05', 10, 0)], Engine.DEFAULT_SETTINGS, [])
  const lines = buildCsv(book).replace('﻿', '').split('\n')
  assert.equal(lines.length, 2)
  assert.ok(lines[1]?.startsWith('="05",10,'))
  assert.equal(csvFileName('27/11/2026'), 'lao-lotto-27-11-2026.csv')
})

test('result helpers', () => {
  assert.deepEqual(splitResult4('1234'), { winBottom: '12', winTop: '34' })
  assert.equal(splitResult4('123'), null)
  assert.equal(digitsOnly('1a2b3', 2), '12')
})
