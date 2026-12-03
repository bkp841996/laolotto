import { z } from 'zod'

const bodySchema = z.object({
  username: z.string().trim().regex(/^[\w.-]{1,64}$/),
  password: z.string().min(8).max(256),
  role: z.enum(['admin', 'user'])
})

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ status: 400, message: 'ข้อมูลไม่ถูกต้อง (ชื่อผู้ใช้ a-z 0-9 . _ - และรหัสผ่านอย่างน้อย 8 ตัว)' })
  const { username, password, role } = parsed.data

  const envAdmin = useRuntimeConfig(event).admin.username
  if (envAdmin && username.toLowerCase() === envAdmin.toLowerCase()) {
    throw createError({ status: 409, message: 'ชื่อนี้ถูกใช้โดยผู้ดูแลจาก .env' })
  }
  const exists = await useDB(event).prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first()
  if (exists) throw createError({ status: 409, message: 'มีชื่อผู้ใช้นี้แล้ว' })

  await useDB(event)
    .prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
    .bind(username, await hashPassword(password), role)
    .run()
  return { ok: true }
})
