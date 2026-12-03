export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const { results } = await useDB(event)
    .prepare('SELECT id, username, role, totp_enabled, created_at FROM users ORDER BY created_at')
    .all<{ id: number, username: string, role: Role, totp_enabled: number, created_at: number }>()
  return results.map(u => ({ id: u.id, username: u.username, role: u.role, totpEnabled: Boolean(u.totp_enabled), createdAt: u.created_at }))
})
