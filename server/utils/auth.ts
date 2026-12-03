import type { H3Event } from 'h3'
import type { User } from '#auth-utils'

export type Role = 'admin' | 'user'

export interface UserRow {
  id: number
  username: string
  password_hash: string
  role: Role
  totp_secret: string | null
  totp_enabled: number
  totp_failures: number
  totp_last_step: number
  token_version: number
  must_change_password: number
}

export const findUserById = (event: H3Event, id: number) =>
  useDB(event).prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>()

export const sessionUserFrom = (row: UserRow): User => ({
  id: row.id,
  username: row.username,
  role: row.role,
  tokenVersion: row.token_version,
  ...(row.must_change_password ? { mustChangePassword: true } : {})
})

export const envAdminUser = (username: string): User => ({ id: 0, username, role: 'admin', tokenVersion: 0 })

/**
 * Re-validates a session user against the current source of truth (D1 row or env admin).
 * Returns the fresh user, or null when the session must be revoked.
 */
export const resolveSessionUser = async (event: H3Event, user: User): Promise<User | null> => {
  if (user.id === 0) {
    const envName = useRuntimeConfig(event).admin.username
    return envName && envName.toLowerCase() === user.username.toLowerCase() ? envAdminUser(envName) : null
  }
  const row = await findUserById(event, user.id)
  if (!row || row.token_version !== user.tokenVersion) return null
  return sessionUserFrom(row)
}

/** Fresh user for this request (validated by server/middleware/session-guard.ts). */
export const requireAuthUser = async (event: H3Event): Promise<User> => {
  const { user } = await requireUserSession(event)
  return (event.context.authUser as User | undefined) ?? user
}

export const requireAdmin = async (event: H3Event): Promise<User> => {
  const user = await requireAuthUser(event)
  if (user.role !== 'admin') throw createError({ status: 403, message: 'เฉพาะผู้ดูแลระบบเท่านั้น' })
  return user
}

let dummyHash: Promise<string> | undefined
/** Verifies a password, spending the same scrypt time when the user does not exist (no username probing). */
export const verifyPasswordFor = async (row: UserRow | null, password: string) => {
  if (row) return verifyPassword(row.password_hash, password)
  dummyHash ??= hashPassword('dummy-password-for-timing')
  await verifyPassword(await dummyHash, password)
  return false
}

export const writeAudit = (event: H3Event, username: string, action: string, detail: string) =>
  useDB(event).prepare('INSERT INTO audit_log (at, username, action, detail) VALUES (?, ?, ?, ?)')
    .bind(Date.now(), username, action, detail)
