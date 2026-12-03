import type { H3Event } from 'h3'

export type Role = 'admin' | 'user'

export interface UserRow {
  id: number
  username: string
  password_hash: string
  role: Role
  totp_secret: string | null
  totp_enabled: number
  totp_failures: number
}

export const findUserById = (event: H3Event, id: number) =>
  useDB(event).prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>()

export const requireAdmin = async (event: H3Event) => {
  const session = await requireUserSession(event)
  if (session.user.role !== 'admin') throw createError({ status: 403, message: 'เฉพาะผู้ดูแลระบบเท่านั้น' })
  return session
}
