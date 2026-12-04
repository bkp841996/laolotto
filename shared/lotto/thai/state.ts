// Thai lottery draw: data model, defaults and server-side command validation (pure).
import { DrawForbiddenError, MAX_AMOUNT, type DrawActor } from '../state.ts'

export const THAI_TYPES = ['top3', 'tod3', 'front3', 'back3', 'top2', 'bottom2'] as const
export type ThaiType = typeof THAI_TYPES[number]

export const THAI_TYPE_LABELS: Record<ThaiType, string> = {
  top3: '3 ตัวบน',
  tod3: '3 ตัวโต๊ด',
  front3: '3 ตัวหน้า',
  back3: '3 ตัวท้าย',
  top2: '2 ตัวบน',
  bottom2: '2 ตัวล่าง'
}

/** Number of digits a bet of each type must have. */
export const THAI_DIGITS: Record<ThaiType, 2 | 3> = { top3: 3, tod3: 3, front3: 3, back3: 3, top2: 2, bottom2: 2 }

export type ThaiTypeMap<T> = Record<ThaiType, T>

export interface ThaiSettings {
  /** Payout per 1 baht staked. */
  rates: ThaiTypeMap<number>
  discountPercent: number
  layoffDiscountPercent: number
  /** Maximum payout per number (tod: per permutation group); 0 = compare with net held income. */
  budgets: ThaiTypeMap<number>
  /** Numbers paying half rate, per type. */
  halfNumbers: ThaiTypeMap<string[]>
  /** Numbers closed for betting (warning only, like the Lao draw), per type. */
  closedNumbers: ThaiTypeMap<string[]>
  /** Tod also wins when the first prize matches the bet exactly (not only another permutation). */
  todIncludesExact: boolean
}

export interface ThaiWager {
  type: ThaiType
  number: string
  amount: number
}

export interface ThaiLayoff extends ThaiWager {
  id: string
  isAutoCut?: boolean
  createdBy?: string
}

export interface ThaiBet extends ThaiLayoff {
  customer: string
  createdAt: number
}

export interface ThaiResults {
  /** First prize, 6 digits (3 ตัวบน = last 3, 2 ตัวบน = last 2). */
  first: string
  front3: [string, string]
  back3: [string, string]
  bottom2: string
}

export interface ThaiDraw {
  drawName: string
  settings: ThaiSettings
  bets: ThaiBet[]
  layoffs: ThaiLayoff[]
  results: ThaiResults
  closed: boolean
}

const typeMap = <T>(make: (type: ThaiType) => T) =>
  Object.fromEntries(THAI_TYPES.map(type => [type, make(type)])) as ThaiTypeMap<T>

export const DEFAULT_THAI_SETTINGS: ThaiSettings = {
  rates: { top3: 900, tod3: 150, front3: 450, back3: 450, top2: 90, bottom2: 90 },
  discountPercent: 0,
  layoffDiscountPercent: 0,
  budgets: typeMap(() => 0),
  halfNumbers: typeMap(() => []),
  closedNumbers: typeMap(() => []),
  todIncludesExact: true
}

export const EMPTY_THAI_RESULTS: ThaiResults = { first: '', front3: ['', ''], back3: ['', ''], bottom2: '' }

const today = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok' }).format()

export const initialThaiDraw = (settings: ThaiSettings = DEFAULT_THAI_SETTINGS): ThaiDraw => ({
  drawName: today(),
  settings: JSON.parse(JSON.stringify(settings)) as ThaiSettings,
  bets: [],
  layoffs: [],
  results: { ...EMPTY_THAI_RESULTS, front3: ['', ''], back3: ['', ''] },
  closed: false
})

/** Fills fields added after a draw was stored (older draws keep the original rules). */
export const normalizeThaiDraw = (draw: ThaiDraw): ThaiDraw => ({
  ...draw,
  closed: draw.closed === true,
  settings: { ...draw.settings, todIncludesExact: draw.settings.todIncludesExact !== false }
})

// ---------- validation ----------

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const requireValid: (condition: unknown) => asserts condition = (condition) => {
  if (!condition) throw new TypeError('ข้อมูลที่ส่งมาไม่ถูกต้อง')
}
const validMoney = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_AMOUNT
const validId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,80}$/.test(value)
const isType = (value: unknown): value is ThaiType => typeof value === 'string' && (THAI_TYPES as readonly string[]).includes(value)
export const validThaiNumber = (type: ThaiType, value: unknown): value is string =>
  typeof value === 'string' && (THAI_DIGITS[type] === 3 ? /^\d{3}$/ : /^\d{2}$/).test(value)

const validateTypeMap = <T>(value: unknown, check: (v: unknown, type: ThaiType) => v is T): ThaiTypeMap<T> => {
  requireValid(record(value))
  return typeMap((type) => {
    const v = value[type]
    requireValid(check(v, type))
    return v
  })
}

const numberList = (v: unknown, type: ThaiType): v is string[] =>
  Array.isArray(v) && v.length <= 1000 && v.every(n => validThaiNumber(type, n)) && new Set(v).size === v.length

const validateSettings = (value: unknown): ThaiSettings => {
  requireValid(record(value))
  const percent = (v: unknown): v is number => validMoney(v) && v <= 100
  requireValid(percent(value.discountPercent) && percent(value.layoffDiscountPercent))
  requireValid(typeof value.todIncludesExact === 'boolean')
  return {
    rates: validateTypeMap(value.rates, validMoney),
    discountPercent: value.discountPercent,
    layoffDiscountPercent: value.layoffDiscountPercent,
    budgets: validateTypeMap(value.budgets, validMoney),
    halfNumbers: validateTypeMap(value.halfNumbers, numberList),
    closedNumbers: validateTypeMap(value.closedNumbers, numberList),
    todIncludesExact: value.todIncludesExact
  }
}

const validateResults = (value: unknown): ThaiResults => {
  requireValid(record(value))
  const { first, front3, back3, bottom2 } = value
  const partial = (v: unknown, max: number): v is string => typeof v === 'string' && new RegExp(`^\\d{0,${max}}$`).test(v)
  const pair = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && v.every(x => partial(x, 3))
  requireValid(partial(first, 6) && pair(front3) && pair(back3) && partial(bottom2, 2))
  return { first, front3: [front3[0], front3[1]], back3: [back3[0], back3[1]], bottom2 }
}

const parseLayoff = (row: unknown): ThaiLayoff => {
  requireValid(record(row))
  const { id, type, number, amount } = row
  requireValid(validId(id) && isType(type) && validThaiNumber(type, number) && validMoney(amount) && amount > 0)
  return { id, type, number, amount, ...(row.isAutoCut === true ? { isAutoCut: true } : {}) }
}

const parseBet = (row: unknown): ThaiBet => {
  const layoff = parseLayoff(row)
  requireValid(record(row))
  const { customer, createdAt } = row
  requireValid(typeof customer === 'string' && customer.length <= 200 && typeof createdAt === 'number' && Number.isSafeInteger(createdAt) && createdAt >= 0)
  return { ...layoff, customer, createdAt }
}

const applyRows = <T extends ThaiLayoff>(rows: T[], change: unknown, parseRow: (row: unknown) => T, createdBy?: string) => {
  requireValid(record(change) && Array.isArray(change.add) && Array.isArray(change.remove))
  requireValid(change.remove.every(validId))
  const remove = new Set(change.remove)
  const remaining = rows.filter(row => !remove.has(row.id))
  const ids = new Set(remaining.map(row => row.id))
  for (const raw of change.add) {
    const row = parseRow(raw)
    if (createdBy) row.createdBy = createdBy
    requireValid(!ids.has(row.id))
    remaining.push(row)
    ids.add(row.id)
  }
  return remaining
}

const FIELDS = ['drawName', 'settings', 'results', 'closed'] as const
const COLLECTIONS = ['bets', 'layoffs'] as const

/** Same rules as the Lao draw: admin-only reset/settings/closed, closed draws freeze bets, server stamps createdBy. */
export const applyThaiCommand = (draw: ThaiDraw, command: unknown, actor?: DrawActor): ThaiDraw => {
  requireValid(record(command))
  const isAdmin = !actor || actor.role === 'admin'
  if (command.type === 'reset') {
    if (!isAdmin) throw new DrawForbiddenError('เฉพาะผู้ดูแลเท่านั้นที่เริ่มงวดใหม่ได้')
    return initialThaiDraw(draw.settings)
  }
  requireValid(command.type === 'patch' && record(command.patch))
  const { patch } = command
  requireValid(Object.keys(patch).every(key => ([...FIELDS, ...COLLECTIONS] as readonly string[]).includes(key)))
  if (!isAdmin && ('settings' in patch || 'closed' in patch)) {
    throw new DrawForbiddenError('เฉพาะผู้ดูแลเท่านั้นที่แก้ตั้งค่างวดหรือเปิด/ปิดรับโพยได้')
  }
  const next = { ...draw }
  if ('drawName' in patch) {
    requireValid(typeof patch.drawName === 'string' && patch.drawName.length <= 120)
    next.drawName = patch.drawName
  }
  if ('settings' in patch) next.settings = validateSettings(patch.settings)
  if ('results' in patch) next.results = validateResults(patch.results)
  if ('closed' in patch) {
    requireValid(typeof patch.closed === 'boolean')
    next.closed = patch.closed
  }
  if ('bets' in patch) {
    if (draw.closed || next.closed) throw new TypeError('ปิดรับโพยแล้ว แก้ไขโพยไม่ได้')
    next.bets = applyRows(draw.bets, patch.bets, parseBet, actor?.username)
  }
  if ('layoffs' in patch) next.layoffs = applyRows(draw.layoffs, patch.layoffs, parseLayoff, actor?.username)
  return next
}
