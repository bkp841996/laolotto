export default defineEventHandler(async (event) => {
  const user = await requireAuthUser(event)
  const lottery = lotteryParam(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const body = await readBody<{ version?: unknown, command?: unknown } | undefined>(event)
  return editDraw(useDB(event), lottery, body, { username: user.username, role: user.role })
})
