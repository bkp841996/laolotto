export default defineEventHandler(async (event) => {
  const me = await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ status: 400, message: 'ไม่พบผู้ใช้' })
  const target = await findUserById(event, id)
  if (!target) throw createError({ status: 404, message: 'ไม่พบผู้ใช้' })
  // token_version bump: sessions created with the old authenticator stop working.
  await useDB(event).batch([
    useDB(event).prepare(`UPDATE users SET totp_secret = NULL, totp_enabled = 0, totp_failures = 0, totp_last_step = 0,
      token_version = token_version + 1 WHERE id = ?`).bind(id),
    writeAudit(event, me.username, 'user.reset2fa', `รีเซ็ต 2FA ของ ${target.username}`)
  ])
  return { ok: true }
})
