import { z } from 'zod'

const bodySchema = z.object({
  username: z.string().trim().regex(/^[\w.-]{1,64}$/),
  password: z.string().min(8).max(256),
  role: z.enum(['admin', 'user'])
})

export default defineEventHandler(async (event) => {
  const me = await requireAdmin(event)
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ status: 400, message: 'ข้อมูลไม่ถูกต้อง (ชื่อผู้ใช้ a-z 0-9 . _ - และรหัสผ่านอย่างน้อย 8 ตัว)' })
  const { username, password, role } = parsed.data

  const envAdmin = useRuntimeConfig(event).admin.username
  if (envAdmin && username.toLowerCase() === envAdmin.toLowerCase()) {
    throw createError({ status: 409, message: 'ชื่อนี้ถูกใช้โดยผู้ดูแลจาก .env' })
  }
  const db = useDB(event)
  // INSERT OR IGNORE + changes check: the UNIQUE (NOCASE) index decides duplicates, even under races.
  const [inserted] = await db.batch([
    db.prepare('INSERT OR IGNORE INTO users (username, password_hash, role, must_change_password) VALUES (?, ?, ?, 1)')
      .bind(username, await hashPassword(password), role),
    db.prepare(`INSERT INTO audit_log (at, username, action, detail) SELECT ?, ?, 'user.create', ? WHERE changes() = 1`)
      .bind(Date.now(), me.username, `เพิ่มผู้ใช้ ${username} (${role === 'admin' ? 'Admin' : 'User'})`)
  ])
  if (inserted?.meta.changes !== 1) throw createError({ status: 409, message: 'มีชื่อผู้ใช้นี้แล้ว' })
  return { ok: true }
})
