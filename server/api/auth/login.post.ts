import { z } from 'zod'

const bodySchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(256),
  token: z.string().min(1)
})

const PENDING_MS = 5 * 60_000
const invalid = () => createError({ status: 401, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' })

export default defineEventHandler(async (event) => {
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ status: 400, message: 'กรุณากรอกข้อมูลให้ครบ' })
  const { username, password, token } = parsed.data

  const captcha = await verifyTurnstileToken(token, event)
  if (!captcha.success) throw createError({ status: 400, message: 'ยืนยันว่าไม่ใช่บอทไม่ผ่าน กรุณาลองใหม่' })

  // Admin from env (NUXT_ADMIN_USERNAME / NUXT_ADMIN_PASSWORD): takes precedence, skips 2FA by design.
  const admin = useRuntimeConfig(event).admin
  if (admin.username && admin.password && username.toLowerCase() === admin.username.toLowerCase()) {
    if (!(await safeEqual(password, admin.password))) throw invalid()
    await replaceUserSession(event, { user: envAdminUser(admin.username) })
    await writeAudit(event, admin.username, 'auth.login', 'เข้าสู่ระบบ (ผู้ดูแลจาก env)').run()
    return { step: 'done' as const }
  }

  const user = await useDB(event)
    .prepare('SELECT * FROM users WHERE username = ?')
    .bind(username)
    .first<UserRow>()
  if (!(await verifyPasswordFor(user, password)) || !user) throw invalid()

  // Password OK: hold the user in a server-only pending state until the 2FA code is verified.
  await replaceUserSession(event, { secure: { pendingUserId: user.id, pendingUntil: Date.now() + PENDING_MS } })

  if (user.totp_enabled) return { step: 'verify' as const }

  // First login (or 2FA reset by an admin): enrol a new authenticator.
  const secret = generateTotpSecret()
  await useDB(event).prepare('UPDATE users SET totp_secret = ? WHERE id = ?').bind(secret, user.id).run()
  return { step: 'setup' as const, secret, uri: totpUri(secret, user.username) }
})
