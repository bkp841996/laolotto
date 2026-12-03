export default defineEventHandler(async (event) => {
  await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const body = await readBody<{ version?: unknown, command?: unknown } | undefined>(event)
  return editDraw(useDB(event), body)
})
