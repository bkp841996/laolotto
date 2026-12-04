// Audit entries for Thai draw commands (same actions as the Lao draw, see ../audit.ts).
import type { AuditEntry } from '../audit.ts'
import { THAI_TYPE_LABELS, THAI_TYPES, type ThaiDraw, type ThaiLayoff, type ThaiSettings } from './state.ts'

const MAX_LISTED = 10
const money = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })

const listRows = (rows: ThaiLayoff[], withCustomer: boolean) => {
  const shown = rows.slice(0, MAX_LISTED).map((row) => {
    const customer = withCustomer && 'customer' in row && typeof row.customer === 'string' ? ` (${row.customer})` : ''
    return `${THAI_TYPE_LABELS[row.type]} ${row.number}=${money(row.amount)}${customer}`
  })
  const more = rows.length > MAX_LISTED ? ` และอีก ${rows.length - MAX_LISTED} รายการ` : ''
  return `${rows.length} รายการ: ${shown.join(', ')}${more}`
}

const added = <T extends ThaiLayoff>(prev: T[], next: T[]) => {
  const before = new Set(prev.map(r => r.id))
  return next.filter(r => !before.has(r.id))
}
const removed = <T extends ThaiLayoff>(prev: T[], ids: unknown) => {
  const wanted = new Set(Array.isArray(ids) ? ids : [])
  return prev.filter(r => wanted.has(r.id))
}

const describeSettings = (prev: ThaiSettings, next: ThaiSettings) => {
  const changes: string[] = []
  for (const type of THAI_TYPES) {
    if (prev.rates[type] !== next.rates[type]) changes.push(`อัตรา${THAI_TYPE_LABELS[type]} ${money(prev.rates[type])} → ${money(next.rates[type])}`)
    if (prev.budgets[type] !== next.budgets[type]) changes.push(`เพดาน${THAI_TYPE_LABELS[type]} ${money(prev.budgets[type])} → ${money(next.budgets[type])}`)
    if (prev.halfNumbers[type].join() !== next.halfNumbers[type].join()) changes.push(`จ่ายครึ่ง${THAI_TYPE_LABELS[type]}: ${next.halfNumbers[type].join(', ') || '-'}`)
    if (prev.closedNumbers[type].join() !== next.closedNumbers[type].join()) changes.push(`ปิดรับ${THAI_TYPE_LABELS[type]}: ${next.closedNumbers[type].join(', ') || '-'}`)
  }
  if (prev.discountPercent !== next.discountPercent) changes.push(`ส่วนลดลูกค้า % ${money(prev.discountPercent)} → ${money(next.discountPercent)}`)
  if (prev.layoffDiscountPercent !== next.layoffDiscountPercent) changes.push(`ส่วนลดตัดส่ง % ${money(prev.layoffDiscountPercent)} → ${money(next.layoffDiscountPercent)}`)
  if (prev.todIncludesExact !== next.todIncludesExact) {
    changes.push(`โต๊ดนับตรงตัว: ${prev.todIncludesExact ? 'นับ' : 'ไม่นับ'} → ${next.todIncludesExact ? 'นับ' : 'ไม่นับ'}`)
  }
  return changes.join(' · ')
}

export const describeThaiCommand = (prev: ThaiDraw, next: ThaiDraw, command: { type?: unknown, patch?: unknown }): AuditEntry[] => {
  if (command.type === 'reset') {
    return [{ action: 'draw.reset', detail: `เริ่มงวดใหม่ (งวดเดิม "${prev.drawName}": โพย ${prev.bets.length} รายการ, ตัดส่ง ${prev.layoffs.length} รายการ)` }]
  }
  const patch = (command.patch ?? {}) as Record<string, { remove?: unknown } | undefined>
  const entries: AuditEntry[] = []
  const newBets = added(prev.bets, next.bets)
  if (newBets.length) entries.push({ action: 'bet.add', detail: `เพิ่มโพย ${listRows(newBets, true)}` })
  const goneBets = removed(prev.bets, patch.bets?.remove)
  if (goneBets.length) entries.push({ action: 'bet.remove', detail: `ลบโพย ${listRows(goneBets, true)}` })
  const newCuts = added(prev.layoffs, next.layoffs)
  if (newCuts.length) entries.push({ action: 'layoff.add', detail: `ตัดส่ง${newCuts.every(r => r.isAutoCut) ? ' (คัดอัตโนมัติ)' : ''} ${listRows(newCuts, false)}` })
  const goneCuts = removed(prev.layoffs, patch.layoffs?.remove)
  if (goneCuts.length) entries.push({ action: 'layoff.remove', detail: `ลบตัดส่ง ${listRows(goneCuts, false)}` })
  if (JSON.stringify(prev.results) !== JSON.stringify(next.results)) {
    const r = next.results
    entries.push({ action: 'result', detail: `รางวัลที่ 1 ${r.first || '-'} · หน้า ${r.front3.filter(Boolean).join(', ') || '-'} · ท้าย ${r.back3.filter(Boolean).join(', ') || '-'} · ล่าง ${r.bottom2 || '-'}` })
  }
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) entries.push({ action: 'settings', detail: describeSettings(prev.settings, next.settings) })
  if (prev.drawName !== next.drawName) entries.push({ action: 'draw.rename', detail: `ชื่องวด → ${next.drawName}` })
  if (prev.closed !== next.closed) entries.push(next.closed ? { action: 'draw.close', detail: 'ปิดรับโพย' } : { action: 'draw.open', detail: 'เปิดรับโพย' })
  return entries
}
