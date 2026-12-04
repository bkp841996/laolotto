export default defineEventHandler(async (event) => {
  const user = await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ status: 404, message: 'ไม่พบงวดนี้' })
  const row = await useDB(event).prepare('SELECT draw_name, lottery FROM draw_history WHERE id = ?').bind(id).first<{ draw_name: string, lottery: Lottery }>()
  if (!row) throw createError({ status: 404, message: 'ไม่พบงวดนี้' })
  await useDB(event).batch([
    useDB(event).prepare('DELETE FROM draw_history WHERE id = ?').bind(id),
    useDB(event).prepare('INSERT INTO audit_log (at, username, action, detail, lottery) VALUES (?, ?, ?, ?, ?)')
      .bind(Date.now(), user.username, 'history.delete', `ลบประวัติงวด "${row.draw_name}"`, row.lottery)
  ])
  return { ok: true }
})
