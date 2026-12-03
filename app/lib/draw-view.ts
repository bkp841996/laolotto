// Pure view helpers for the dashboard (no DOM, no Vue) so they can be unit-tested with node --test.
import * as Engine from '../../shared/lotto/engine.ts'
import type { Draw, SavedBet } from '../../shared/lotto/state.ts'

export const DEFAULT_CUSTOMER = 'ลูกค้าทั่วไป'

export type RestrictSide = 'both' | 'top' | 'bottom'
export type RestrictAction = 'half' | 'closed' | 'clear'
export type RiskSort = 'maxPayout' | 'topPayout' | 'bottomPayout' | 'number'
export type HeatLevel = 'empty' | 'safe' | 'warn' | 'danger'

export const fmt = (num: unknown) => {
  const n = Number(num) || 0
  return n.toLocaleString('th-TH', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })
}

export const fmtSigned = (num: unknown) => {
  const n = Number(num) || 0
  return `${n > 0 ? '+' : ''}${fmt(n)} ฿`
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

export const sideLabel = (sides: Engine.Sides) => sides.top && sides.bottom ? 'บน+ล่าง' : sides.top ? 'บน' : 'ล่าง'

export interface RestrictionTag {
  number: string
  kind: 'closed' | 'half'
  label: string
}

export const restrictionTags = (settings: Engine.Settings): RestrictionTag[] => {
  const tags: RestrictionTag[] = []
  for (const number of Engine.ALL_NUMBERS) {
    const closed = settings.closedNumbers[number]
    const half = settings.halfNumbers[number]
    if (closed && (closed.top || closed.bottom)) {
      tags.push({ number, kind: 'closed', label: `ปิดรับ ${number} (${sideLabel(closed)})` })
    } else if (half && (half.top || half.bottom)) {
      tags.push({ number, kind: 'half', label: `จ่ายครึ่ง ${number} (${sideLabel(half)})` })
    }
  }
  return tags
}

/** Mutates settings: half and closed are mutually exclusive per number; sides accumulate. */
export const applyRestriction = (settings: Engine.Settings, number: string, action: RestrictAction, side: RestrictSide) => {
  const top = side === 'both' || side === 'top'
  const bottom = side === 'both' || side === 'bottom'
  if (action === 'clear') {
    delete settings.halfNumbers[number]
    delete settings.closedNumbers[number]
    return
  }
  const [target, other] = action === 'half'
    ? [settings.halfNumbers, settings.closedNumbers]
    : [settings.closedNumbers, settings.halfNumbers]
  delete other[number]
  target[number] = { top: top || Boolean(target[number]?.top), bottom: bottom || Boolean(target[number]?.bottom) }
}

export const customerNames = (bets: SavedBet[]) =>
  Array.from(new Set(bets.map(b => (b.customer || '').trim()).filter(Boolean)))

export const filterBets = (bets: SavedBet[], filter: string, limit = 200) => {
  const query = filter.trim().toLowerCase()
  return bets.slice().reverse()
    .filter(b => !query || b.number.includes(query) || (b.customer || '').toLowerCase().includes(query))
    .slice(0, limit)
}

export const hitRestrictions = (numbers: string[], top: number, bottom: number, settings: Engine.Settings) => {
  const closed: string[] = []
  const half: string[] = []
  for (const n of numbers) {
    const c = settings.closedNumbers[n]
    const h = settings.halfNumbers[n]
    if ((c?.top && top > 0) || (c?.bottom && bottom > 0)) closed.push(n)
    else if ((h?.top && top > 0) || (h?.bottom && bottom > 0)) half.push(n)
  }
  return { closed, half }
}

export const riskRows = (book: Engine.Book, opts: { onlyActive: boolean, onlyRisky: boolean, sort: RiskSort }) => {
  let rows = book.rows.slice()
  if (opts.onlyActive) rows = rows.filter(r => r.betTop > 0 || r.betBottom > 0 || r.layoffTop > 0 || r.layoffBottom > 0)
  if (opts.onlyRisky) {
    rows = rows.filter(r => r.suggestedLayoffTop > 0 || r.suggestedLayoffBottom > 0 || r.pnlIfTopOnly < 0 || r.pnlIfBottomOnly < 0)
  }
  return rows.sort((a, b) => {
    if (opts.sort === 'number') return a.number.localeCompare(b.number)
    if (opts.sort === 'topPayout') return b.payoutIfTop - a.payoutIfTop
    if (opts.sort === 'bottomPayout') return b.payoutIfBottom - a.payoutIfBottom
    const diff = Math.max(b.payoutIfTop, b.payoutIfBottom) - Math.max(a.payoutIfTop, a.payoutIfBottom)
    return diff || a.number.localeCompare(b.number)
  })
}

export const heatLevel = (row: Engine.RiskRow, totals: Engine.Book['totals']): HeatLevel => {
  if (row.heldTop + row.heldBottom <= 0) return 'empty'
  const ratioTop = totals.thresholdTop > 0 ? row.payoutIfTop / totals.thresholdTop : 0
  const ratioBottom = totals.thresholdBottom > 0 ? row.payoutIfBottom / totals.thresholdBottom : 0
  const maxRatio = Math.max(ratioTop, ratioBottom)
  if (row.pnlIfTopOnly < 0 || row.pnlIfBottomOnly < 0 || maxRatio > 1) return 'danger'
  return maxRatio >= 0.7 ? 'warn' : 'safe'
}

export interface CustomerSummary {
  name: string
  top: number
  bottom: number
  gross: number
  net: number
}

export const customerSummary = (bets: SavedBet[], discountPercent: number): CustomerSummary[] => {
  const map = new Map<string, CustomerSummary>()
  const ratio = 1 - discountPercent / 100
  for (const b of bets) {
    const name = (b.customer || '').trim() || DEFAULT_CUSTOMER
    const row = map.get(name) ?? { name, top: 0, bottom: 0, gross: 0, net: 0 }
    const top = Number(b.topAmount) || 0
    const bottom = Number(b.bottomAmount) || 0
    row.top += top
    row.bottom += bottom
    row.gross += top + bottom
    row.net += (top + bottom) * ratio
    map.set(name, row)
  }
  return [...map.values()].sort((a, b) => b.gross - a.gross)
}

export const buildCsv = (book: Engine.Book) => {
  const header = ['เลข', 'แทงบน', 'ตัดส่งบน', 'ถือบน', 'จ่ายถ้าออกบน', 'ผลได้เสียบน', 'แทงล่าง', 'ตัดส่งล่าง', 'ถือล่าง', 'จ่ายถ้าออกล่าง', 'ผลได้เสียล่าง']
  const lines = [header.join(',')]
  for (const r of book.rows) {
    if (r.betTop === 0 && r.betBottom === 0 && r.layoffTop === 0 && r.layoffBottom === 0) continue
    lines.push([`="${r.number}"`, r.betTop, r.layoffTop, r.heldTop, r.payoutIfTop, r.pnlIfTopOnly,
      r.betBottom, r.layoffBottom, r.heldBottom, r.payoutIfBottom, r.pnlIfBottomOnly].join(','))
  }
  return '﻿' + lines.join('\n')
}

export const csvFileName = (drawName: string) => `lao-lotto-${(drawName || 'draw').replace(/[/\\:*?"<>|]/g, '-')}.csv`

/** Splits a 4-digit Lao result into [winBottom, winTop] (first two / last two digits). */
export const splitResult4 = (result4: string) => result4.length === 4 ? { winBottom: result4.slice(0, 2), winTop: result4.slice(2, 4) } : null

export const digitsOnly = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max)

const customerKey = (name: string | undefined) => (name || '').trim() || DEFAULT_CUSTOMER

/** Plain-text statement for one customer, ready to paste into LINE. */
export const customerSlip = (draw: Draw, customer: string) => {
  const name = customerKey(customer)
  const bets = draw.bets.filter(b => customerKey(b.customer) === name)
  const book = Engine.calculateBook(draw.bets, draw.settings, draw.layoffs)
  const settlement = Engine.settleDraw(book, draw.winTop, draw.winBottom, draw.bets)
  const discount = draw.settings.discountPercent
  const gross = bets.reduce((sum, b) => sum + b.topAmount + b.bottomAmount, 0)
  const net = gross * (1 - discount / 100)

  const lines = [`สรุปยอด ${name} · งวด ${draw.drawName}`, ...bets.map(b => `${b.number} = ${fmt(b.topAmount)}×${fmt(b.bottomAmount)}`)]
  lines.push(`ยอดแทง ${fmt(gross)} ฿${discount ? ` · ส่วนลด ${fmt(discount)}% · สุทธิ ${fmt(net)} ฿` : ''}`)

  if (!settlement) {
    lines.push(`สรุป: ลูกค้าจ่าย ${fmt(net)} ฿ (ยังไม่ออกผล)`)
    return lines.join('\n')
  }
  const row = settlement.customerBreakdown.find(c => c.customer === name)
  const winTop = row?.winTopPayout ?? 0
  const winBottom = row?.winBottomPayout ?? 0
  const win = winTop + winBottom
  lines.push(`ผล: บน ${settlement.winTop || '-'} / ล่าง ${settlement.winBottom || '-'}`)
  if (win > 0) {
    const parts = [winTop > 0 ? `บน ${fmt(winTop)}` : '', winBottom > 0 ? `ล่าง ${fmt(winBottom)}` : ''].filter(Boolean).join(' / ')
    lines.push(`ถูกรางวัล ${fmt(win)} ฿ (${parts})`)
  }
  const balance = net - win
  lines.push(balance > 0 ? `สรุป: ลูกค้าจ่าย ${fmt(balance)} ฿` : balance < 0 ? `สรุป: เจ้ามือจ่าย ${fmt(-balance)} ฿` : 'สรุป: เสมอ ไม่มียอดค้าง')
  return lines.join('\n')
}
