export default defineEventHandler(async (event) => {
  await requireUserSession(event)
  const lottery = getQuery(event).lottery
  const filter = lottery === 'lao' || lottery === 'thai' ? lottery : null
  const select = `SELECT id, lottery, draw_name, gross, net_held, payout, net_profit, win_top, win_bottom, bet_count, closed_at, closed_by FROM draw_history`
  const db = useDB(event)
  const statement = filter
    ? db.prepare(`${select} WHERE lottery = ? ORDER BY closed_at DESC LIMIT 500`).bind(filter)
    : db.prepare(`${select} ORDER BY closed_at DESC LIMIT 500`)
  const { results } = await statement.all<{
    id: number, lottery: Lottery, draw_name: string, gross: number, net_held: number, payout: number, net_profit: number,
    win_top: string, win_bottom: string, bet_count: number, closed_at: number, closed_by: string
  }>()
  return results.map(r => ({
    id: r.id,
    lottery: r.lottery,
    drawName: r.draw_name,
    gross: r.gross,
    netHeld: r.net_held,
    payout: r.payout,
    netProfit: r.net_profit,
    winTop: r.win_top,
    winBottom: r.win_bottom,
    betCount: r.bet_count,
    closedAt: r.closed_at,
    closedBy: r.closed_by
  }))
})
