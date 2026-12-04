export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const query = getQuery(event)
  const limit = Math.min(Math.max(Number(query.limit) || 100, 1), 200)
  const before = Number(query.before)
  const db = useDB(event)
  const statement = Number.isSafeInteger(before) && before > 0
    ? db.prepare('SELECT id, at, username, action, detail, lottery FROM audit_log WHERE id < ? ORDER BY id DESC LIMIT ?').bind(before, limit)
    : db.prepare('SELECT id, at, username, action, detail, lottery FROM audit_log ORDER BY id DESC LIMIT ?').bind(limit)
  const { results } = await statement.all<{ id: number, at: number, username: string, action: string, detail: string, lottery: string | null }>()
  return results
})
