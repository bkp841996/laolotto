import { normalizeDraw, type Draw } from '#shared/lotto/state'
import { normalizeThaiDraw, type ThaiDraw } from '#shared/lotto/thai/state'

export default defineEventHandler(async (event) => {
  await requireUserSession(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ status: 404, message: 'ไม่พบงวดนี้' })
  const row = await useDB(event)
    .prepare('SELECT id, lottery, state, closed_at, closed_by FROM draw_history WHERE id = ?')
    .bind(id)
    .first<{ id: number, lottery: Lottery, state: string, closed_at: number, closed_by: string }>()
  if (!row) throw createError({ status: 404, message: 'ไม่พบงวดนี้' })
  const base = { id: row.id, closedAt: row.closed_at, closedBy: row.closed_by }
  return row.lottery === 'thai'
    ? { ...base, lottery: 'thai' as const, draw: normalizeThaiDraw(JSON.parse(row.state) as ThaiDraw) }
    : { ...base, lottery: 'lao' as const, draw: normalizeDraw(JSON.parse(row.state) as Draw) }
})
