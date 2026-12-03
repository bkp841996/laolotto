import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types'
import { calculateBook, settleDraw } from '#shared/lotto/engine'
import { COALESCED_ACTIONS, describeCommand, mergeDetail, type AuditEntry } from '#shared/lotto/audit'
import { applyDrawCommand, DrawForbiddenError, initialDraw, normalizeDraw, type Draw, type DrawActor, type DrawResponse } from '#shared/lotto/state'

const MAX_STATE_BYTES = 1_500_000
const COALESCE_MS = 2 * 60_000

interface DrawRow {
  version: number
  state: string
}

const readDraw = async (db: D1Database): Promise<DrawRow> => {
  const query = 'SELECT version, state FROM draw WHERE id = 1'
  const existing = await db.prepare(query).first<DrawRow>()
  if (existing) return existing
  await db.prepare('INSERT OR IGNORE INTO draw (id, version, state) VALUES (1, 0, ?)')
    .bind(JSON.stringify(initialDraw())).run()
  const created = await db.prepare(query).first<DrawRow>()
  if (!created) throw new Error('Failed to initialize the active draw')
  return created
}

export const getDraw = async (db: D1Database): Promise<DrawResponse> => {
  const row = await readDraw(db)
  return { version: row.version, draw: normalizeDraw(JSON.parse(row.state) as Draw) }
}

export const summarizeDraw = (draw: Draw) => {
  const book = calculateBook(draw.bets, draw.settings, draw.layoffs)
  const settlement = settleDraw(book, draw.winTop, draw.winBottom, draw.bets)
  const payout = settlement?.totalPayout ?? 0
  return {
    gross: book.totals.grossTotal,
    netHeld: book.totals.netHeldIncome,
    payout,
    netProfit: book.totals.netHeldIncome - payout,
    winTop: settlement?.winTop ?? '',
    winBottom: settlement?.winBottom ?? ''
  }
}

/** Statements that only take effect if the draw row still carries this writer's token. */
const guarded = (db: D1Database, token: string) => ({
  insertAudit: (at: number, username: string, entry: AuditEntry) => db.prepare(
    `INSERT INTO audit_log (at, username, action, detail)
     SELECT ?, ?, ?, ? WHERE (SELECT write_token FROM draw WHERE id = 1) = ?`
  ).bind(at, username, entry.action, entry.detail, token),
  updateAudit: (id: number, at: number, detail: string) => db.prepare(
    `UPDATE audit_log SET at = ?, detail = ?
     WHERE id = ? AND (SELECT write_token FROM draw WHERE id = 1) = ?`
  ).bind(at, detail, id, token),
  archive: (draw: Draw, at: number, username: string) => {
    const s = summarizeDraw(draw)
    return db.prepare(
      `INSERT INTO draw_history (draw_name, state, gross, net_held, payout, net_profit, win_top, win_bottom, bet_count, closed_at, closed_by)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT write_token FROM draw WHERE id = 1) = ?`
    ).bind(draw.drawName, JSON.stringify(draw), s.gross, s.netHeld, s.payout, s.netProfit, s.winTop, s.winBottom, draw.bets.length, at, username, token)
  }
})

export const editDraw = async (
  db: D1Database,
  body: { version?: unknown, command?: unknown } | undefined,
  actor: DrawActor
): Promise<DrawResponse> => {
  if (typeof body?.version !== 'number' || !Number.isSafeInteger(body.version) || body.version < 0) {
    throw createError({ status: 400, message: 'กรุณาระบุเวอร์ชันของงวด' })
  }
  const row = await readDraw(db)
  if (row.version !== body.version) throw createError({ status: 409 })
  const prev = normalizeDraw(JSON.parse(row.state) as Draw)
  let draw: Draw
  try {
    draw = applyDrawCommand(prev, body.command, actor)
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
  const entries = describeCommand(prev, draw, command)
  const now = Date.now()
  const token = crypto.randomUUID()
  const g = guarded(db, token)

  // Optimistic lock: the UPDATE only wins if nobody wrote since we read; the guarded
  // statements in the same batch then see our token, otherwise they do nothing.
  const statements: D1PreparedStatement[] = [
    db.prepare('UPDATE draw SET version = version + 1, state = ?, write_token = ? WHERE id = 1 AND version = ?')
      .bind(state, token, row.version)
  ]
  if (command.type === 'reset' && (prev.bets.length || prev.layoffs.length)) {
    statements.push(g.archive(prev, now, actor.username))
  }
  if (entries.length) {
    const last = await db.prepare('SELECT id, at, username, action, detail FROM audit_log ORDER BY id DESC LIMIT 1')
      .first<{ id: number, at: number, username: string, action: string, detail: string }>()
    for (const entry of entries) {
      const merge = last && COALESCED_ACTIONS.has(entry.action) && last.action === entry.action
        && last.username === actor.username && now - last.at < COALESCE_MS
      statements.push(merge ? g.updateAudit(last.id, now, mergeDetail(entry.action, last.detail, entry.detail)) : g.insertAudit(now, actor.username, entry))
    }
  }

  const [result] = await db.batch(statements)
  if (result?.meta.changes !== 1) throw createError({ status: 409 })
  return { version: row.version + 1, draw }
}
