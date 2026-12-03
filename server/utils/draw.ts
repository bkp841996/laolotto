import type { D1Database } from '@cloudflare/workers-types'
import { applyDrawCommand, initialDraw, type Draw, type DrawResponse } from '#shared/lotto/state'

const MAX_STATE_BYTES = 1_500_000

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
  return { version: row.version, draw: JSON.parse(row.state) as Draw }
}

export const editDraw = async (db: D1Database, body: { version?: unknown, command?: unknown } | undefined): Promise<DrawResponse> => {
  if (typeof body?.version !== 'number' || !Number.isSafeInteger(body.version) || body.version < 0) {
    throw createError({ status: 400, message: 'กรุณาระบุเวอร์ชันของงวด' })
  }
  const row = await readDraw(db)
  if (row.version !== body.version) throw createError({ status: 409 })
  let draw: Draw
  try {
    draw = applyDrawCommand(JSON.parse(row.state) as Draw, body.command)
  } catch (error) {
    if (error instanceof TypeError) throw createError({ status: 400, message: error.message })
    throw error
  }
  const state = JSON.stringify(draw)
  if (new TextEncoder().encode(state).byteLength > MAX_STATE_BYTES) {
    throw createError({ status: 413, message: 'งวดนี้มีข้อมูลเกินขนาดที่รองรับ' })
  }
  // Optimistic lock: only one writer per version wins.
  const result = await db.prepare('UPDATE draw SET version = version + 1, state = ? WHERE id = 1 AND version = ?')
    .bind(state, row.version).run()
  if (result.meta.changes !== 1) throw createError({ status: 409 })
  return { version: row.version + 1, draw }
}
