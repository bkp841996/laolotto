declare module '#auth-utils' {
  interface User {
    /** 0 = the admin defined in env (NUXT_ADMIN_*), not stored in D1 */
    id: number
    username: string
    role: 'admin' | 'user'
    /** Must match users.token_version, otherwise the session is revoked (always 0 for the env admin). */
    tokenVersion: number
    /** Admin-chosen password: every API except changing it is blocked until the user picks a new one. */
    mustChangePassword?: boolean
  }

  /** Server-only (never sent to the browser): password passed, waiting for the 2FA code. */
  interface SecureSessionData {
    pendingUserId?: number
    pendingUntil?: number
  }
}

export {}
