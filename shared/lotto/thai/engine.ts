// Thai lottery calculations (pure): expand/parse entries, risk book, settlement, auto-cut, slips.
import {
  THAI_DIGITS, THAI_TYPE_LABELS, THAI_TYPES,
  type ThaiDraw, type ThaiLayoff, type ThaiResults, type ThaiSettings, type ThaiType, type ThaiWager
} from './state.ts'

export const ALL_3 = Array.from({ length: 1000 }, (_, i) => String(i).padStart(3, '0'))
export const ALL_2 = Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0'))
export const DEFAULT_CUSTOMER = 'ลูกค้าทั่วไป'

const money = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })

/** Digits sorted: numbers sharing a key are permutations of each other (tod group). */
export const todKey = (number: string) => number.split('').sort().join('')

export const permutations = (number: string): string[] => {
  if (number.length <= 1) return [number]
  const out = new Set<string>()
  for (let i = 0; i < number.length; i++) {
    for (const rest of permutations(number.slice(0, i) + number.slice(i + 1))) out.add(number[i] + rest)
  }
  return [...out].sort()
}

export type ThaiEntryMode = 'single' | 'reverse' | 'door19' | 'front' | 'back' | 'doubles'

/** Expands typed input into numbers: 2 or 3 digits as typed, reversed permutations, or 2-digit sets from one digit. */
export const expandThai = (input: string, mode: ThaiEntryMode): string[] => {
  const raw = input.trim()
  if (mode === 'doubles') return ALL_2.filter(n => n[0] === n[1])
  if (mode === 'door19' || mode === 'front' || mode === 'back') {
    if (!/^\d$/.test(raw)) return []
    const front = ALL_2.filter(n => n[0] === raw)
    const back = ALL_2.filter(n => n[1] === raw)
    if (mode === 'front') return front
    if (mode === 'back') return back
    return [...new Set([...front, ...back])].sort()
  }
  if (!/^\d{2,3}$/.test(raw)) return []
  return mode === 'reverse' ? permutations(raw) : [raw]
}

// ---------- bulk text parser ----------

const KEYWORDS: { pattern: RegExp, type3?: ThaiType, type2?: ThaiType }[] = [
  { pattern: /^(บน|ตรง|เต็ง|top)$/i, type3: 'top3', type2: 'top2' },
  { pattern: /^(โต๊ด|โต้ด|โต๊|tod)$/i, type3: 'tod3' },
  { pattern: /^(หน้า|front)$/i, type3: 'front3' },
  { pattern: /^(ท้าย|back)$/i, type3: 'back3' },
  { pattern: /^(ล่าง|bottom)$/i, type2: 'bottom2' }
]

export interface ThaiParseResult {
  parsed: ThaiWager[]
  errors: { lineNo: number, line: string }[]
}

/**
 * One line per entry:
 *   "123=50*50" → 3 ตัวบน 50 + โต๊ด 50 · "12=100*50" → 2 ตัวบน 100 + ล่าง 50 · "123=50" → บนอย่างเดียว
 *   "123 บน 50 โต๊ด 20" · "123 หน้า 50 ท้าย 50" · "12 ล่าง 30" · append "กลับ" for all permutations
 *   several numbers: "123-456 = 20*10"
 */
export const parseThaiBulk = (text: string): ThaiParseResult => {
  const parsed: ThaiWager[] = []
  const errors: ThaiParseResult['errors'] = []
  text.split(/\r?\n/).forEach((original, index) => {
    const line = original.trim()
    if (!line) return
    const fail = () => errors.push({ lineNo: index + 1, line })
    const reverse = /กลับ|กลับเลข|rev/i.test(line)
    const cleaned = line.replace(/กลับเลข|กลับ|rev/gi, ' ').replace(/[×xX*]/g, '*').replace(/บาท|฿/g, ' ')
    const match = cleaned.match(/^\s*([\d\s,\-/]+?)\s*(?:=|:|\s)\s*(.+)$/)
    if (!match) return fail()
    const numbers = (match[1] ?? '').split(/[\s,\-/]+/).filter(Boolean)
    if (!numbers.length || !numbers.every(n => /^\d{2,3}$/.test(n))) return fail()
    const digits = numbers[0]!.length
    if (!numbers.every(n => n.length === digits)) return fail()
    const rest = (match[2] ?? '').trim()

    const amounts: { type: ThaiType, amount: number }[] = []
    if (/^[\d.]+(\s*\*\s*[\d.]+)?$/.test(rest)) {
      const [first, second] = rest.split('*').map(v => Number(v.trim()))
      const pair: [ThaiType, ThaiType] = digits === 3 ? ['top3', 'tod3'] : ['top2', 'bottom2']
      if (first) amounts.push({ type: pair[0], amount: first })
      if (second) amounts.push({ type: pair[1], amount: second })
    } else {
      const tokens = rest.split(/\s+/)
      for (let i = 0; i < tokens.length; i += 2) {
        const keyword = KEYWORDS.find(k => k.pattern.test(tokens[i] ?? ''))
        const type = digits === 3 ? keyword?.type3 : keyword?.type2
        const amount = Number(tokens[i + 1])
        if (!type || !Number.isFinite(amount) || amount <= 0) return fail()
        amounts.push({ type, amount })
      }
    }
    if (!amounts.length || amounts.some(a => !Number.isFinite(a.amount) || a.amount <= 0)) return fail()
    for (const number of numbers) {
      for (const n of reverse ? permutations(number) : [number]) {
        for (const a of amounts) parsed.push({ type: a.type, number: n, amount: a.amount })
      }
    }
  })
  return { parsed, errors }
}

// ---------- risk book ----------

const sumBy = <T>(rows: T[], key: (row: T) => string, value: (row: T) => number) => {
  const map = new Map<string, number>()
  for (const row of rows) map.set(key(row), (map.get(key(row)) ?? 0) + value(row))
  return map
}

export const effectiveRate = (settings: ThaiSettings, type: ThaiType, number: string) =>
  settings.halfNumbers[type].includes(number) ? settings.rates[type] / 2 : settings.rates[type]

/** Held stake per type+number (bets minus layoffs, never negative). */
const heldMaps = (bets: ThaiWager[], layoffs: ThaiWager[]) => {
  const bet = sumBy(bets, w => `${w.type}:${w.number}`, w => w.amount)
  const cut = sumBy(layoffs, w => `${w.type}:${w.number}`, w => w.amount)
  return (type: ThaiType, number: string) => {
    const b = bet.get(`${type}:${number}`) ?? 0
    const l = cut.get(`${type}:${number}`) ?? 0
    return { bet: b, layoff: l, held: Math.max(0, b - l) }
  }
}

export interface ThaiTopRow {
  number: string
  top3: number
  tod3: number
  top2: number
  payout: number
  pnl: number
}

export interface ThaiNumberRow {
  type: ThaiType
  number: string
  bet: number
  layoff: number
  held: number
  payout: number
  pnl: number
}

const topN = (values: number[], n: number) => values.slice().sort((a, b) => b - a).slice(0, n).reduce((s, v) => s + v, 0)
const bottomN = (values: number[], n: number) => values.slice().sort((a, b) => a - b).slice(0, n).reduce((s, v) => s + v, 0)

export const calculateThaiBook = (bets: ThaiWager[], settings: ThaiSettings, layoffs: ThaiWager[] = []) => {
  const held = heldMaps(bets, layoffs)
  const payoutOf = (type: ThaiType, number: string) => held(type, number).held * effectiveRate(settings, type, number)

  const grossByType = Object.fromEntries(THAI_TYPES.map(t => [t, 0])) as Record<ThaiType, number>
  for (const b of bets) grossByType[b.type] += b.amount
  const layoffGross = layoffs.reduce((s, l) => s + l.amount, 0)
  const grossTotal = Object.values(grossByType).reduce((s, v) => s + v, 0)
  const discountAmount = grossTotal * settings.discountPercent / 100
  const netLayoffCost = layoffGross * (1 - settings.layoffDiscountPercent / 100)
  const netHeldIncome = grossTotal - discountAmount - netLayoffCost

  // tod pays when the first prize is any permutation of the bet → sum each permutation group once
  const todGroup = new Map<string, number>()
  for (const n of ALL_3) todGroup.set(todKey(n), (todGroup.get(todKey(n)) ?? 0) + payoutOf('tod3', n))
  // Tod payout if the first prize ends in X: the whole group, minus X's own tod when exact matches don't count
  const todPayoutIf = (number: string) =>
    (todGroup.get(todKey(number)) ?? 0) - (settings.todIncludesExact ? 0 : payoutOf('tod3', number))
  // Worst case per group (what the tod ceiling compares against)
  const todRisk = new Map<string, number>()
  for (const n of ALL_3) todRisk.set(todKey(n), Math.max(todRisk.get(todKey(n)) ?? 0, todPayoutIf(n)))

  // 3 ตัวบน, โต๊ด and 2 ตัวบน all come from the same first prize: payout if its last 3 digits are X
  const topRows: ThaiTopRow[] = ALL_3.map((number) => {
    const top3 = payoutOf('top3', number)
    const tod3 = todPayoutIf(number)
    const top2 = payoutOf('top2', number.slice(1))
    const payout = top3 + tod3 + top2
    return { number, top3, tod3, top2, payout, pnl: netHeldIncome - payout }
  })

  const numberRows = (type: ThaiType): ThaiNumberRow[] => (THAI_DIGITS[type] === 3 ? ALL_3 : ALL_2).map((number) => {
    const h = held(type, number)
    const payout = h.held * effectiveRate(settings, type, number)
    return { type, number, ...h, payout, pnl: netHeldIncome - payout }
  })
  const rows = Object.fromEntries(THAI_TYPES.map(t => [t, numberRows(t)])) as Record<ThaiType, ThaiNumberRow[]>

  // bottom2 is one number; front3/back3 draw two numbers each → worst case pays the two biggest
  const worstPayout = Math.max(...topRows.map(r => r.payout))
    + Math.max(...rows.bottom2.map(r => r.payout))
    + topN(rows.front3.map(r => r.payout), 2)
    + topN(rows.back3.map(r => r.payout), 2)
  const bestPayout = Math.min(...topRows.map(r => r.payout))
    + Math.min(...rows.bottom2.map(r => r.payout))
    + bottomN(rows.front3.map(r => r.payout), 2)
    + bottomN(rows.back3.map(r => r.payout), 2)
  const worstTop = topRows.reduce((a, r) => (r.payout > a.payout ? r : a), topRows[0]!)

  const thresholds = Object.fromEntries(THAI_TYPES.map(t =>
    [t, settings.budgets[t] > 0 ? settings.budgets[t] : Math.max(0, netHeldIncome)])) as Record<ThaiType, number>

  return {
    settings,
    topRows,
    rows,
    todGroup,
    todRisk,
    thresholds,
    totals: {
      grossByType,
      grossTotal,
      discountAmount,
      layoffGross,
      netLayoffCost,
      netHeldIncome,
      worstPayout,
      bestPayout,
      worstCasePnl: netHeldIncome - worstPayout,
      bestCasePnl: netHeldIncome - bestPayout,
      worstTop
    }
  }
}

export type ThaiBook = ReturnType<typeof calculateThaiBook>

// ---------- results & settlement ----------

/** Derived winning numbers; fields stay '' until fully entered. */
export const thaiWinners = (results: ThaiResults) => {
  const first = /^\d{6}$/.test(results.first) ? results.first : ''
  return {
    top3: first ? first.slice(3) : '',
    top2: first ? first.slice(4) : '',
    front3: results.front3.filter(n => /^\d{3}$/.test(n)),
    back3: results.back3.filter(n => /^\d{3}$/.test(n)),
    bottom2: /^\d{2}$/.test(results.bottom2) ? results.bottom2 : ''
  }
}
export type ThaiWinners = ReturnType<typeof thaiWinners>

/** How many times a wager on `number` of `type` wins (front3/back3 can hit twice when both drawn numbers match). */
export const thaiHits = (type: ThaiType, number: string, w: ThaiWinners, todIncludesExact = true): number => {
  switch (type) {
    case 'top3': return w.top3 && number === w.top3 ? 1 : 0
    case 'tod3': return w.top3 && todKey(number) === todKey(w.top3) && (todIncludesExact || number !== w.top3) ? 1 : 0
    case 'top2': return w.top2 && number === w.top2 ? 1 : 0
    case 'bottom2': return w.bottom2 && number === w.bottom2 ? 1 : 0
    case 'front3': return w.front3.filter(n => n === number).length
    case 'back3': return w.back3.filter(n => n === number).length
  }
}

export interface ThaiCustomerSettlement {
  customer: string
  gross: number
  net: number
  winByType: Record<ThaiType, number>
  win: number
  housePnl: number
}

export const customerName = (name: string | undefined) => (name || '').trim() || DEFAULT_CUSTOMER

export const settleThaiDraw = (draw: Pick<ThaiDraw, 'bets' | 'layoffs' | 'settings' | 'results'>) => {
  const w = thaiWinners(draw.results)
  if (!w.top3 && !w.bottom2 && !w.front3.length && !w.back3.length) return null
  const { settings } = draw
  const held = heldMaps(draw.bets, draw.layoffs)

  // House pays only what it still holds (layoffs are paid by the big dealer)
  const payoutByType = Object.fromEntries(THAI_TYPES.map(t => [t, 0])) as Record<ThaiType, number>
  const seen = new Set<string>()
  for (const b of draw.bets) {
    const key = `${b.type}:${b.number}`
    if (seen.has(key)) continue
    seen.add(key)
    payoutByType[b.type] += held(b.type, b.number).held * effectiveRate(settings, b.type, b.number) * thaiHits(b.type, b.number, w, settings.todIncludesExact)
  }
  const totalPayout = Object.values(payoutByType).reduce((s, v) => s + v, 0)
  const book = calculateThaiBook(draw.bets, settings, draw.layoffs)

  const customers = new Map<string, ThaiCustomerSettlement>()
  const ratio = 1 - settings.discountPercent / 100
  for (const b of draw.bets) {
    const name = customerName(b.customer)
    const c = customers.get(name) ?? {
      customer: name, gross: 0, net: 0, win: 0, housePnl: 0,
      winByType: Object.fromEntries(THAI_TYPES.map(t => [t, 0])) as Record<ThaiType, number>
    }
    c.gross += b.amount
    c.net += b.amount * ratio
    const win = b.amount * effectiveRate(settings, b.type, b.number) * thaiHits(b.type, b.number, w, settings.todIncludesExact)
    c.winByType[b.type] += win
    c.win += win
    c.housePnl = c.net - c.win
    customers.set(name, c)
  }
  return {
    winners: w,
    payoutByType,
    totalPayout,
    netHeldIncome: book.totals.netHeldIncome,
    netProfit: book.totals.netHeldIncome - totalPayout,
    customerBreakdown: [...customers.values()].sort((a, b) => b.win - a.win)
  }
}

// ---------- auto-cut ----------

export interface ThaiCutItem {
  type: ThaiType
  number: string
  held: number
  payout: number
  cut: number
}

/**
 * Layoffs that bring every type/number (tod: every permutation group) under its ceiling.
 * Ceilings that track net held income move as layoffs are added, so iterate until stable.
 */
export const computeThaiAutoCut = (bets: ThaiWager[], settings: ThaiSettings, layoffs: ThaiWager[] = []) => {
  const added: ThaiWager[] = []
  const items = new Map<string, ThaiCutItem>()
  for (let round = 0; round < 25; round++) {
    const book = calculateThaiBook(bets, settings, [...layoffs, ...added])
    const held = heldMaps(bets, [...layoffs, ...added])
    let changed = false
    const cut = (type: ThaiType, number: string, amount: number, payoutBefore: number) => {
      const rounded = Math.ceil(amount * 100) / 100
      if (rounded <= 0) return
      added.push({ type, number, amount: rounded })
      const key = `${type}:${number}`
      const prev = items.get(key)
      items.set(key, { type, number, held: prev?.held ?? held(type, number).held, payout: prev?.payout ?? payoutBefore, cut: (prev?.cut ?? 0) + rounded })
      changed = true
    }
    for (const type of THAI_TYPES) {
      const limit = book.thresholds[type]
      if (type === 'tod3') {
        const groups = new Map<string, string[]>()
        for (const n of ALL_3) groups.set(todKey(n), [...(groups.get(todKey(n)) ?? []), n])
        for (const [key, members] of groups) {
          // risk follows the tod rule (exact match counted or not); rounds repeat until under the ceiling
          let excess = (book.todRisk.get(key) ?? 0) - limit
          if (excess <= 0.005) continue
          // trim the biggest payouts in the group first
          for (const n of members.slice().sort((a, b) => held('tod3', b).held * effectiveRate(settings, 'tod3', b) - held('tod3', a).held * effectiveRate(settings, 'tod3', a))) {
            const rate = effectiveRate(settings, 'tod3', n)
            const payout = held('tod3', n).held * rate
            if (excess <= 0.005 || payout <= 0 || rate <= 0) continue
            const take = Math.min(payout, excess)
            cut('tod3', n, take / rate, payout)
            excess -= take
          }
        }
        continue
      }
      for (const row of book.rows[type]) {
        const rate = effectiveRate(settings, type, row.number)
        if (row.payout - limit > 0.005 && rate > 0) cut(type, row.number, (row.payout - limit) / rate, row.payout)
      }
    }
    if (!changed) break
  }
  const list = [...items.values()].sort((a, b) => THAI_TYPES.indexOf(a.type) - THAI_TYPES.indexOf(b.type) || a.number.localeCompare(b.number))
  return {
    items: list,
    total: list.reduce((s, i) => s + i.cut, 0),
    layoffs: list.map(i => ({ type: i.type, number: i.number, amount: i.cut })),
    projected: calculateThaiBook(bets, settings, [...layoffs, ...added])
  }
}

// ---------- text outputs ----------

/** Plain-text layoff slip for the big dealer, grouped by type. */
export const formatThaiLayoffSlip = (layoffs: ThaiLayoff[]) => {
  const merged = sumBy(layoffs, l => `${l.type}:${l.number}`, l => l.amount)
  const lines: string[] = []
  for (const type of THAI_TYPES) {
    const rows = [...merged].filter(([k]) => k.startsWith(`${type}:`)).map(([k, v]) => `${k.split(':')[1]}=${money(v)}`)
    if (rows.length) lines.push(`${THAI_TYPE_LABELS[type]}: ${rows.join(', ')}`)
  }
  const total = layoffs.reduce((s, l) => s + l.amount, 0)
  return { text: lines.join('\n'), count: merged.size, total }
}

/** Statement for one customer, ready to paste into LINE. */
export const thaiCustomerSlip = (draw: ThaiDraw, customer: string) => {
  const name = customerName(customer)
  const bets = draw.bets.filter(b => customerName(b.customer) === name)
  const gross = bets.reduce((s, b) => s + b.amount, 0)
  const discount = draw.settings.discountPercent
  const net = gross * (1 - discount / 100)
  const lines = [`สรุปยอด ${name} · หวยไทย งวด ${draw.drawName}`]
  for (const type of THAI_TYPES) {
    const rows = bets.filter(b => b.type === type)
    if (rows.length) lines.push(`${THAI_TYPE_LABELS[type]}: ${rows.map(b => `${b.number}=${money(b.amount)}`).join(', ')}`)
  }
  lines.push(`ยอดแทง ${money(gross)} ฿${discount ? ` · ส่วนลด ${money(discount)}% · สุทธิ ${money(net)} ฿` : ''}`)
  const settlement = settleThaiDraw(draw)
  if (!settlement) {
    lines.push(`สรุป: ลูกค้าจ่าย ${money(net)} ฿ (ยังไม่ออกผล)`)
    return lines.join('\n')
  }
  const w = settlement.winners
  lines.push(`ผล: 3 ตัวบน ${w.top3 || '-'} · 2 ตัวล่าง ${w.bottom2 || '-'}`)
  const row = settlement.customerBreakdown.find(c => c.customer === name)
  const wins = THAI_TYPES.filter(t => (row?.winByType[t] ?? 0) > 0).map(t => `${THAI_TYPE_LABELS[t]} ${money(row!.winByType[t])}`)
  if (row && row.win > 0) lines.push(`ถูกรางวัล ${money(row.win)} ฿ (${wins.join(' / ')})`)
  const balance = net - (row?.win ?? 0)
  lines.push(balance > 0 ? `สรุป: ลูกค้าจ่าย ${money(balance)} ฿` : balance < 0 ? `สรุป: เจ้ามือจ่าย ${money(-balance)} ฿` : 'สรุป: เสมอ ไม่มียอดค้าง')
  return lines.join('\n')
}

export const buildThaiCsv = (book: ThaiBook) => {
  const lines = ['ประเภท,เลข,แทง,ตัดส่ง,ถือ,จ่ายถ้าออก,ผลได้เสีย']
  for (const type of THAI_TYPES) {
    for (const r of book.rows[type]) {
      if (!r.bet && !r.layoff) continue
      lines.push([THAI_TYPE_LABELS[type], `="${r.number}"`, r.bet, r.layoff, r.held, r.payout, r.pnl].join(','))
    }
  }
  return '﻿' + lines.join('\n')
}

export interface ThaiCustomerSummary {
  name: string
  gross: number
  net: number
  byType: Record<ThaiType, number>
}

/** Stake per customer (and per bet type) before any result is known. */
export const thaiCustomerSummary = (bets: (ThaiWager & { customer?: string })[], discountPercent: number): ThaiCustomerSummary[] => {
  const map = new Map<string, ThaiCustomerSummary>()
  for (const b of bets) {
    const name = customerName(b.customer)
    const row = map.get(name) ?? { name, gross: 0, net: 0, byType: Object.fromEntries(THAI_TYPES.map(t => [t, 0])) as Record<ThaiType, number> }
    row.gross += b.amount
    row.net += b.amount * (1 - discountPercent / 100)
    row.byType[b.type] += b.amount
    map.set(name, row)
  }
  return [...map.values()].sort((a, b) => b.gross - a.gross)
}
