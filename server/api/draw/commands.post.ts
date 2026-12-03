export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const body = await readBody<{ version?: unknown, command?: unknown } | undefined>(event)
  return editDraw(useDB(event), body, { username: user.username, role: user.role === 'admin' ? 'admin' : 'user' })
})
