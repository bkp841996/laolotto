export default defineEventHandler(async (event) => {
  const me = await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ status: 400, message: 'ไม่พบผู้ใช้' })
  if (id === me.id) throw createError({ status: 400, message: 'ลบบัญชีตัวเองไม่ได้' })

  const target = await findUserById(event, id)
  if (!target) throw createError({ status: 404, message: 'ไม่พบผู้ใช้' })
  if (target.role === 'admin') {
    const admins = await useDB(event).prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").first<{ n: number }>()
    // Keep at least one D1 admin unless an env admin exists to recover access.
    if ((admins?.n ?? 0) <= 1 && !useRuntimeConfig(event).admin.username) {
      throw createError({ status: 400, message: 'ต้องมีผู้ดูแลอย่างน้อย 1 คน' })
    }
  }
  // Deleting the row also ends the user's sessions (session-guard finds no row).
  await useDB(event).batch([
    useDB(event).prepare('DELETE FROM users WHERE id = ?').bind(id),
    writeAudit(event, me.username, 'user.delete', `ลบผู้ใช้ ${target.username}`)
  ])
  return { ok: true }
})
