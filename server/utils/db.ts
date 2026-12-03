import type { D1Database } from '@cloudflare/workers-types'
import type { H3Event } from 'h3'

export const useDB = (event: H3Event): D1Database => {
  const db = (event.context.cloudflare?.env as { DB?: D1Database } | undefined)?.DB
  if (!db) throw createError({ status: 500, message: 'D1 binding "DB" is not configured' })
  return db
}
