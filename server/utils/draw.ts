import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types'
import type { H3Event } from 'h3'
import { calculateBook, settleDraw } from '#shared/lotto/engine'
import { COALESCED_ACTIONS, describeCommand, mergeDetail, type AuditEntry } from '#shared/lotto/audit'
import { applyDrawCommand, DrawForbiddenError, initialDraw, normalizeDraw, type Draw, type DrawActor } from '#shared/lotto/state'
import { calculateThaiBook, settleThaiDraw } from '#shared/lotto/thai/engine'
import { describeThaiCommand } from '#shared/lotto/thai/audit'
import { applyThaiCommand, initialThaiDraw, normalizeThaiDraw, type ThaiDraw } from '#shared/lotto/thai/state'
import { isLottery, type Lottery } from '#shared/lotto/lottery'

const MAX_STATE_BYTES = 1_500_000
const COALESCE_MS = 2 * 60_000

export type { Lottery }

/** Route param → lottery, 404 for anything else. */
export const lotteryParam = (event: H3Event): Lottery => {
  const value = getRouterParam(event, 'lottery')
  if (!isLottery(value)) throw createError({ status: 404, message: 'ไม่พบหวยนี้' })
  return value
}

interface DrawSummary {
  gross: number
  netHeld: number
  payout: number
  netProfit: number
  winTop: string
  winBottom: string
  betCount: number
}

/** Everything that differs between lotteries; storage, locking, audit and history are shared. */
interface LotteryModule<D extends { drawName: string, bets: unknown[], layoffs: unknown[] }> {
  initial: () => D
  normalize: (draw: D) => D
  apply: (draw: D, command: unknown, actor: DrawActor) => D
  describe: (prev: D, next: D, command: { type?: unknown, patch?: unknown }) => AuditEntry[]
  summarize: (draw: D) => DrawSummary
}

const lao: LotteryModule<Draw> = {
  initial: () => initialDraw(),
  normalize: normalizeDraw,
  apply: applyDrawCommand,
  describe: describeCommand,
  summarize: (draw) => {
    const book = calculateBook(draw.bets, draw.settings, draw.layoffs)
    const settlement = settleDraw(book, draw.winTop, draw.winBottom, draw.bets)
    const payout = settlement?.totalPayout ?? 0
    return {
      gross: book.totals.grossTotal,
      netHeld: book.totals.netHeldIncome,
      payout,
      netProfit: book.totals.netHeldIncome - payout,
      winTop: settlement?.winTop ?? '',
      winBottom: settlement?.winBottom ?? '',
      betCount: draw.bets.length
    }
  }
}

const thai: LotteryModule<ThaiDraw> = {
  initial: () => initialThaiDraw(),
  normalize: normalizeThaiDraw,
  apply: applyThaiCommand,
  describe: describeThaiCommand,
  summarize: (draw) => {
    const book = calculateThaiBook(draw.bets, draw.settings, draw.layoffs)
    const settlement = settleThaiDraw(draw)
    const payout = settlement?.totalPayout ?? 0
    return {
      gross: book.totals.grossTotal,
      netHeld: book.totals.netHeldIncome,
      payout,
      netProfit: book.totals.netHeldIncome - payout,
      winTop: settlement?.winners.top3 ?? '',
      winBottom: settlement?.winners.bottom2 ?? '',
      betCount: draw.bets.length
    }
  }
}

interface DrawRow {
  version: number
  state: string
}

const readRow = async (db: D1Database, lottery: Lottery, initial: () => unknown): Promise<DrawRow> => {
  const query = 'SELECT version, state FROM draws WHERE lottery = ?'
  const existing = await db.prepare(query).bind(lottery).first<DrawRow>()
  if (existing) return existing
  await db.prepare('INSERT OR IGNORE INTO draws (lottery, version, state) VALUES (?, 0, ?)')
    .bind(lottery, JSON.stringify(initial())).run()
  const created = await db.prepare(query).bind(lottery).first<DrawRow>()
  if (!created) throw new Error('Failed to initialize the active draw')
  return created
}

/** Statements that only take effect if this lottery's draw row still carries the writer's token. */
const guarded = (db: D1Database, lottery: Lottery, token: string) => {
  const isOurs = '(SELECT write_token FROM draws WHERE lottery = ?) = ?'
  return {
    insertAudit: (at: number, username: string, entry: AuditEntry) => db.prepare(
      `INSERT INTO audit_log (at, username, action, detail, lottery) SELECT ?, ?, ?, ?, ? WHERE ${isOurs}`
    ).bind(at, username, entry.action, entry.detail, lottery, lottery, token),
    updateAudit: (id: number, at: number, detail: string) => db.prepare(
      `UPDATE audit_log SET at = ?, detail = ? WHERE id = ? AND ${isOurs}`
    ).bind(at, detail, id, lottery, token),
    archive: (drawName: string, state: string, s: DrawSummary, at: number, username: string) => db.prepare(
      `INSERT INTO draw_history (lottery, draw_name, state, gross, net_held, payout, net_profit, win_top, win_bottom, bet_count, closed_at, closed_by)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${isOurs}`
    ).bind(lottery, drawName, state, s.gross, s.netHeld, s.payout, s.netProfit, s.winTop, s.winBottom, s.betCount, at, username, lottery, token)
  }
}

const getFor = async <D extends { drawName: string, bets: unknown[], layoffs: unknown[] }>(db: D1Database, lottery: Lottery, module: LotteryModule<D>) => {
  const row = await readRow(db, lottery, module.initial)
  return { version: row.version, draw: module.normalize(JSON.parse(row.state) as D) }
}

const editFor = async <D extends { drawName: string, bets: unknown[], layoffs: unknown[] }>(
  db: D1Database,
  lottery: Lottery,
  module: LotteryModule<D>,
  body: { version?: unknown, command?: unknown } | undefined,
  actor: DrawActor
) => {
  if (typeof body?.version !== 'number' || !Number.isSafeInteger(body.version) || body.version < 0) {
    throw createError({ status: 400, message: 'กรุณาระบุเวอร์ชันของงวด' })
  }
  const row = await readRow(db, lottery, module.initial)
  if (row.version !== body.version) throw createError({ status: 409 })
  const prev = module.normalize(JSON.parse(row.state) as D)
  let draw: D
  try {
    draw = module.apply(prev, body.command, actor)
  } catch (error) {
    if (error instanceof DrawForbiddenError) throw createError({ status: 403, message: error.message })
    if (error instanceof TypeError) throw createError({ status: 400, message: error.message })
    throw error
  }
  const state = JSON.stringify(draw)
  if (new TextEncoder().encode(state).byteLength > MAX_STATE_BYTES) {
    throw createError({ status: 413, message: 'งวดนี้มีข้อมูลเกินขนาดที่รองรับ' })
  }

  const command = body.command as { type?: unknown, patch?: unknown }
  const entries = module.describe(prev, draw, command)
  const now = Date.now()
  const token = crypto.randomUUID()
  const g = guarded(db, lottery, token)

  // Optimistic lock: the UPDATE only wins if nobody wrote since we read; the guarded
  // statements in the same batch then see our token, otherwise they do nothing.
  const statements: D1PreparedStatement[] = [
    db.prepare('UPDATE draws SET version = version + 1, state = ?, write_token = ? WHERE lottery = ? AND version = ?')
      .bind(state, token, lottery, row.version)
  ]
  if (command.type === 'reset' && (prev.bets.length || prev.layoffs.length)) {
    statements.push(g.archive(prev.drawName, JSON.stringify(prev), module.summarize(prev), now, actor.username))
  }
  if (entries.length) {
    const last = await db.prepare('SELECT id, at, username, action, detail, lottery FROM audit_log ORDER BY id DESC LIMIT 1')
      .first<{ id: number, at: number, username: string, action: string, detail: string, lottery: string | null }>()
    for (const entry of entries) {
      const merge = last && COALESCED_ACTIONS.has(entry.action) && last.action === entry.action
        && last.username === actor.username && last.lottery === lottery && now - last.at < COALESCE_MS
      statements.push(merge ? g.updateAudit(last.id, now, mergeDetail(entry.action, last.detail, entry.detail)) : g.insertAudit(now, actor.username, entry))
    }
  }

  const [result] = await db.batch(statements)
  if (result?.meta.changes !== 1) throw createError({ status: 409 })
  return { version: row.version + 1, draw }
}

export const getDraw = (db: D1Database, lottery: Lottery) =>
  lottery === 'thai' ? getFor(db, lottery, thai) : getFor(db, lottery, lao)

export const editDraw = (db: D1Database, lottery: Lottery, body: { version?: unknown, command?: unknown } | undefined, actor: DrawActor) =>
  lottery === 'thai' ? editFor(db, lottery, thai, body, actor) : editFor(db, lottery, lao, body, actor)
