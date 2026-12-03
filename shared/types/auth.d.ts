declare module '#auth-utils' {
  interface User {
    /** 0 = the admin defined in env (NUXT_ADMIN_*), not stored in D1 */
    id: number
    username: string
    role: 'admin' | 'user'
  }

  /** Server-only (never sent to the browser): password passed, waiting for the 2FA code. */
  interface SecureSessionData {
    pendingUserId?: number
    pendingUntil?: number
  }
}

export {}
