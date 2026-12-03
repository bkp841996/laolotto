export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ status: 400, message: 'ไม่พบผู้ใช้' })
  const result = await useDB(event)
    .prepare('UPDATE users SET totp_secret = NULL, totp_enabled = 0, totp_failures = 0 WHERE id = ?')
    .bind(id)
    .run()
  if (result.meta.changes !== 1) throw createError({ status: 404, message: 'ไม่พบผู้ใช้' })
  return { ok: true }
})
