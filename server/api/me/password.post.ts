import { z } from 'zod'

const bodySchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(8).max(256)
})

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  if (user.id === 0) throw createError({ status: 400, message: 'บัญชีผู้ดูแลจาก .env เปลี่ยนรหัสได้ที่ไฟล์ .env / Cloudflare เท่านั้น' })

  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ status: 400, message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร' })

  const row = await findUserById(event, user.id)
  if (!row || !(await verifyPassword(row.password_hash, parsed.data.currentPassword))) {
    throw createError({ status: 400, message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' })
  }
  await useDB(event).prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(parsed.data.newPassword), user.id).run()
  return { ok: true }
})
