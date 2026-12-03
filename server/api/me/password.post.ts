import { z } from 'zod'

const bodySchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(8).max(256)
})

export default defineEventHandler(async (event) => {
  const user = await requireAuthUser(event)
  if (user.id === 0) throw createError({ status: 400, message: 'บัญชีผู้ดูแลจาก .env เปลี่ยนรหัสได้ที่ไฟล์ .env / Cloudflare เท่านั้น' })

  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ status: 400, message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร' })
  if (parsed.data.newPassword === parsed.data.currentPassword) throw createError({ status: 400, message: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม' })

  const row = await findUserById(event, user.id)
  if (!row || !(await verifyPassword(row.password_hash, parsed.data.currentPassword))) {
    throw createError({ status: 400, message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' })
  }
  // Bumping token_version signs out every other session; this one is re-issued below.
  await useDB(event).batch([
    useDB(event).prepare('UPDATE users SET password_hash = ?, must_change_password = 0, token_version = token_version + 1 WHERE id = ?')
      .bind(await hashPassword(parsed.data.newPassword), user.id),
    writeAudit(event, user.username, 'password.change', 'เปลี่ยนรหัสผ่าน')
  ])
  const fresh = await findUserById(event, user.id)
  if (fresh) await replaceUserSession(event, { user: sessionUserFrom(fresh) })
  return { ok: true }
})
