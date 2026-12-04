export default defineEventHandler(async (event) => {
  await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return getDraw(useDB(event), lotteryParam(event))
})
