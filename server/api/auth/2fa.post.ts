import { z } from 'zod'

const bodySchema = z.object({ code: z.string().trim().regex(/^\d{6}$/) })
const MAX_FAILURES = 5

export default defineEventHandler(async (event) => {
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ status: 400, message: 'กรุณากรอกรหัส 6 หลัก' })

  const session = await getUserSession(event)
  const pending = session.secure
  if (!pending?.pendingUserId || !pending.pendingUntil || pending.pendingUntil < Date.now()) {
    await clearUserSession(event)
    throw createError({ status: 401, message: 'หมดเวลายืนยัน กรุณาเข้าสู่ระบบใหม่' })
  }

  const user = await findUserById(event, pending.pendingUserId)
  if (!user?.totp_secret) {
    await clearUserSession(event)
    throw createError({ status: 401, message: 'กรุณาเข้าสู่ระบบใหม่' })
  }

  if (!(await verifyTotp(user.totp_secret, parsed.data.code))) {
    // Counter lives in D1 (a sealed cookie could be replayed). Every MAX_FAILURES misses
    // force a fresh password + Turnstile round, which throttles brute force.
    const failures = user.totp_failures + 1
    await useDB(event).prepare('UPDATE users SET totp_failures = ? WHERE id = ?').bind(failures, user.id).run()
    if (failures % MAX_FAILURES === 0) {
      await clearUserSession(event)
      throw createError({ status: 401, message: 'ใส่รหัสผิดหลายครั้ง กรุณาเข้าสู่ระบบใหม่' })
    }
    throw createError({ status: 400, message: 'รหัสยืนยันไม่ถูกต้อง' })
  }

  await useDB(event).prepare('UPDATE users SET totp_enabled = 1, totp_failures = 0 WHERE id = ?').bind(user.id).run()
  await replaceUserSession(event, { user: { id: user.id, username: user.username, role: user.role } })
  return { ok: true }
})
