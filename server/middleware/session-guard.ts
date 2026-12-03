// Revalidates every API session against D1 so deleting a user, changing a password or
// resetting 2FA ends existing sessions immediately, and the role always comes from D1.
const PUBLIC_API = new Set(['/api/auth/login', '/api/auth/2fa'])
const ALLOWED_WHILE_CHANGING_PASSWORD = new Set(['/api/me/password', '/api/_auth/session'])

export default defineEventHandler(async (event) => {
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/') || PUBLIC_API.has(path)) return

  const session = await getUserSession(event)
  if (!session.user) return // route handlers decide (requireUserSession → 401)

  const user = await resolveSessionUser(event, session.user)
  if (!user) {
    await clearUserSession(event)
    // The session endpoint then reports "logged out" instead of failing, so the client redirects cleanly.
    if (path === '/api/_auth/session') return
    throw createError({ status: 401, message: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' })
  }

  // Keep the cookie in step with D1 (role or must-change flag changed by an admin).
  if (user.role !== session.user.role || Boolean(user.mustChangePassword) !== Boolean(session.user.mustChangePassword)) {
    await replaceUserSession(event, { user })
  }
  event.context.authUser = user

  if (user.mustChangePassword && !ALLOWED_WHILE_CHANGING_PASSWORD.has(path)) {
    throw createError({ status: 403, message: 'กรุณาเปลี่ยนรหัสผ่านก่อนใช้งาน' })
  }
})
