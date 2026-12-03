import { z } from 'zod'

const bodySchema = z.object({ password: z.string().min(8).max(256) })

export default defineEventHandler(async (event) => {
  const me = await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ status: 400, message: 'ไม่พบผู้ใช้' })
  if (id === me.id) throw createError({ status: 400, message: 'เปลี่ยนรหัสของตัวเองที่ "บัญชีของฉัน"' })
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ status: 400, message: 'รหัสผ่านชั่วคราวต้องมีอย่างน้อย 8 ตัวอักษร' })
  const target = await findUserById(event, id)
  if (!target) throw createError({ status: 404, message: 'ไม่พบผู้ใช้' })
  // Temporary password: user must replace it at next login; existing sessions end now.
  await useDB(event).batch([
    useDB(event).prepare('UPDATE users SET password_hash = ?, must_change_password = 1, token_version = token_version + 1 WHERE id = ?')
      .bind(await hashPassword(parsed.data.password), id),
    writeAudit(event, me.username, 'user.resetPassword', `ตั้งรหัสผ่านชั่วคราวให้ ${target.username}`)
  ])
  return { ok: true }
})
