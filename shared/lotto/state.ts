import * as Engine from './engine.ts'

export interface Layoff extends Engine.Wager {
  id: string
  isAutoCut?: boolean
}

export interface SavedBet extends Layoff {
  customer: string
  createdAt: number
}

export interface Draw {
  drawName: string
  settings: Engine.Settings
  bets: SavedBet[]
  layoffs: Layoff[]
  result4: string
  winTop: string
  winBottom: string
}

export interface DrawResponse {
  version: number
  draw: Draw
}

const fields = ['drawName', 'settings', 'result4', 'winTop', 'winBottom'] as const
const collections = ['bets', 'layoffs'] as const
const numberPattern = /^\d{2}$/
const today = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Vientiane' }).format()
const validMoney = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const validId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,80}$/.test(value)
const validText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const requireValid: (condition: unknown) => asserts condition = (condition) => {
  if (!condition) throw new TypeError('ข้อมูลที่ส่งมาไม่ถูกต้อง')
}

export const initialDraw = (settings = Engine.DEFAULT_SETTINGS): Draw => {
  return { drawName: today(), settings: structuredClone(settings), bets: [], layoffs: [], result4: '', winTop: '', winBottom: '' }
}

export const drawPatch = (previous: Draw, next: Draw) => {
  const patch: Record<string, unknown> = {}
  for (const field of fields) {
    if (JSON.stringify(previous[field]) !== JSON.stringify(next[field])) patch[field] = next[field]
  }
  for (const field of collections) {
    const before = new Set(previous[field].map(row => row.id))
    const after = new Set(next[field].map(row => row.id))
    const add = next[field].filter(row => !before.has(row.id))
    const remove = previous[field].filter(row => !after.has(row.id)).map(row => row.id)
    if (add.length || remove.length) patch[field] = { add, remove }
  }
  return patch
}

const validateSettings = (settings: unknown): Engine.Settings => {
  requireValid(record(settings))
  for (const [key, initial] of Object.entries(Engine.DEFAULT_SETTINGS)) {
    const value = settings[key]
    if (typeof initial === 'number') {
      requireValid(validMoney(value) && (!key.endsWith('Percent') || value <= 100))
    } else {
      requireValid(record(value) && Object.entries(value).every(([number, sides]) =>
        numberPattern.test(number) && record(sides) && typeof sides.top === 'boolean' && typeof sides.bottom === 'boolean'))
    }
  }
  return Object.fromEntries(Object.keys(Engine.DEFAULT_SETTINGS).map(key => [key, settings[key]])) as unknown as Engine.Settings
}

const parseLayoff = (row: unknown): Layoff => {
  requireValid(record(row))
  const { id, number, topAmount, bottomAmount } = row
  requireValid(validId(id) && typeof number === 'string' && numberPattern.test(number))
  requireValid(validMoney(topAmount) && validMoney(bottomAmount) && (topAmount > 0 || bottomAmount > 0))
  return { id, number, topAmount, bottomAmount, ...(row.isAutoCut === true ? { isAutoCut: true } : {}) }
}

const parseBet = (row: unknown): SavedBet => {
  const layoff = parseLayoff(row)
  requireValid(record(row))
  const { customer, createdAt } = row
  requireValid(validText(customer, 200) && typeof createdAt === 'number' && Number.isSafeInteger(createdAt) && createdAt >= 0)
  return { ...layoff, customer, createdAt }
}

const applyRows = <T extends Layoff>(rows: T[], change: unknown, parseRow: (row: unknown) => T) => {
  requireValid(record(change) && Array.isArray(change.add) && Array.isArray(change.remove))
  requireValid(change.remove.every(validId))
  const remove = new Set(change.remove)
  const remaining = rows.filter(row => !remove.has(row.id))
  const ids = new Set(remaining.map(row => row.id))
  for (const rawRow of change.add) {
    const row = parseRow(rawRow)
    requireValid(!ids.has(row.id))
    remaining.push(row)
    ids.add(row.id)
  }
  return remaining
}

export const applyDrawCommand = (draw: Draw, command: unknown): Draw => {
  requireValid(record(command))
  if (command.type === 'reset') return initialDraw(draw.settings)
  requireValid(command.type === 'patch' && record(command.patch))
  const { patch } = command
  requireValid(Object.keys(patch).every(key => [...fields, ...collections].some(field => key === field)))
  const next = { ...draw }
  if ('drawName' in patch) {
    requireValid(validText(patch.drawName, 120))
    next.drawName = patch.drawName
  }
  if ('settings' in patch) next.settings = validateSettings(patch.settings)
  const results = { result4: /^\d{0,4}$/, winTop: /^\d{0,2}$/, winBottom: /^\d{0,2}$/ }
  for (const key of ['result4', 'winTop', 'winBottom'] as const) {
    if (!(key in patch)) continue
    const value = patch[key]
    requireValid(typeof value === 'string' && results[key].test(value))
    next[key] = value
  }
  if ('bets' in patch) next.bets = applyRows(draw.bets, patch.bets, parseBet)
  if ('layoffs' in patch) next.layoffs = applyRows(draw.layoffs, patch.layoffs, parseLayoff)
  return next
}
