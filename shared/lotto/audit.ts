// Turns an applied draw command into human-readable audit entries (pure: shared by server and tests).
import type { Draw, Layoff } from './state.ts'

export type AuditAction =
  | 'bet.add' | 'bet.remove'
  | 'layoff.add' | 'layoff.remove'
  | 'result' | 'settings' | 'draw.rename'
  | 'draw.close' | 'draw.open' | 'draw.reset'

export interface AuditEntry {
  action: AuditAction
  detail: string
}

/** Actions typed character by character: consecutive edits by one user are merged into one row. */
export const COALESCED_ACTIONS: ReadonlySet<AuditAction> = new Set(['result', 'settings', 'draw.rename'])

const MAX_LISTED = 10

const money = (n: number) => n.toLocaleString('th-TH', { maximumFractionDigits: 2 })
const wager = (row: Layoff) => `${row.number}=${money(row.topAmount)}×${money(row.bottomAmount)}`

const listRows = (rows: Layoff[], withCustomer: boolean) => {
  const shown = rows.slice(0, MAX_LISTED).map((row) => {
    const customer = withCustomer && 'customer' in row && typeof row.customer === 'string' ? ` (${row.customer})` : ''
    return wager(row) + customer
  })
  const more = rows.length > MAX_LISTED ? ` และอีก ${rows.length - MAX_LISTED} รายการ` : ''
  return `${rows.length} รายการ: ${shown.join(', ')}${more}`
}

const SETTING_LABELS: Record<string, string> = {
  rateTop: 'อัตราจ่ายบน',
  rateBottom: 'อัตราจ่ายล่าง',
  discountPercent: 'ส่วนลดลูกค้า %',
  layoffDiscountPercent: 'ส่วนลดตัดส่ง %',
  maxBudgetTop: 'เพดานบน',
  maxBudgetBottom: 'เพดานล่าง',
  halfNumbers: 'เลขจ่ายครึ่ง',
  closedNumbers: 'เลขปิดรับ'
}

const describeSettings = (prev: Draw['settings'], next: Draw['settings']) => {
  const changes: string[] = []
  for (const [key, label] of Object.entries(SETTING_LABELS)) {
    const before = prev[key as keyof Draw['settings']]
    const after = next[key as keyof Draw['settings']]
    if (JSON.stringify(before) === JSON.stringify(after)) continue
    if (typeof before === 'number' && typeof after === 'number') changes.push(`${label} ${money(before)} → ${money(after)}`)
    else changes.push(`${label}: ${Object.keys(after as object).sort().join(', ') || '-'}`)
  }
  return changes.join(' · ')
}

const rowsByIds = <T extends Layoff>(rows: T[], ids: unknown) => {
  const wanted = new Set(Array.isArray(ids) ? ids : [])
  return rows.filter(row => wanted.has(row.id))
}

const addedRows = <T extends Layoff>(prev: T[], next: T[]) => {
  const before = new Set(prev.map(row => row.id))
  return next.filter(row => !before.has(row.id))
}

export const describeCommand = (prev: Draw, next: Draw, command: { type?: unknown, patch?: unknown }): AuditEntry[] => {
  if (command.type === 'reset') {
    return [{ action: 'draw.reset', detail: `เริ่มงวดใหม่ (งวดเดิม "${prev.drawName}": โพย ${prev.bets.length} รายการ, ตัดส่ง ${prev.layoffs.length} รายการ)` }]
  }
  const patch = (command.patch ?? {}) as Record<string, { remove?: unknown } | undefined>
  const entries: AuditEntry[] = []

  const added = addedRows(prev.bets, next.bets)
  if (added.length) entries.push({ action: 'bet.add', detail: `เพิ่มโพย ${listRows(added, true)}` })
  const removed = rowsByIds(prev.bets, patch.bets?.remove)
  if (removed.length) entries.push({ action: 'bet.remove', detail: `ลบโพย ${listRows(removed, true)}` })

  const addedLayoffs = addedRows(prev.layoffs, next.layoffs)
  if (addedLayoffs.length) {
    const auto = addedLayoffs.every(row => row.isAutoCut) ? ' (คัดอัตโนมัติ)' : ''
    entries.push({ action: 'layoff.add', detail: `ตัดส่ง${auto} ${listRows(addedLayoffs, false)}` })
  }
  const removedLayoffs = rowsByIds(prev.layoffs, patch.layoffs?.remove)
  if (removedLayoffs.length) entries.push({ action: 'layoff.remove', detail: `ลบตัดส่ง ${listRows(removedLayoffs, false)}` })

  if (prev.result4 !== next.result4 || prev.winTop !== next.winTop || prev.winBottom !== next.winBottom) {
    entries.push({ action: 'result', detail: `ผล ${next.result4 || '-'} · บน ${next.winTop || '-'} · ล่าง ${next.winBottom || '-'}` })
  }
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) {
    entries.push({ action: 'settings', detail: describeSettings(prev.settings, next.settings) })
  }
  if (prev.drawName !== next.drawName) entries.push({ action: 'draw.rename', detail: `ชื่องวด → ${next.drawName}` })
  if (prev.closed !== next.closed) {
    entries.push(next.closed ? { action: 'draw.close', detail: 'ปิดรับโพย' } : { action: 'draw.open', detail: 'เปิดรับโพย' })
  }
  return entries
}

const SEGMENT = ' · '
const segmentLabel = (segment: string) => segment.split(/ \d| \S*→|:/)[0]!.trim()

/**
 * Merges a coalesced entry into the previous one. For settings, each label keeps the
 * value it had at the start of the burst ("90 → 85" + "85 → 80" = "90 → 80"); other
 * coalesced actions (result, rename) simply keep the latest text.
 */
export const mergeDetail = (action: AuditAction, previous: string, latest: string) => {
  if (action !== 'settings') return latest
  const merged = new Map<string, string>()
  for (const segment of previous.split(SEGMENT).filter(Boolean)) merged.set(segmentLabel(segment), segment)
  for (const segment of latest.split(SEGMENT).filter(Boolean)) {
    const label = segmentLabel(segment)
    const before = merged.get(label)?.match(/^(.*?) (\S+) → /)
    const after = segment.match(/^(.*?) (\S+) → (\S+)$/)
    merged.set(label, before && after ? `${label} ${before[2]} → ${after[3]}` : segment)
  }
  return [...merged.values()].join(SEGMENT)
}
