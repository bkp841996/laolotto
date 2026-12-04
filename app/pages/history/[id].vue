<template>
  <UDashboardPanel id="history-detail">
    <template #header>
      <AppNavbar :title="data ? `งวด ${data.draw.drawName}` : 'ประวัติงวด'" :lottery="data?.lottery" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-[1440px] space-y-4 sm:space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-left" label="กลับไปประวัติงวด" to="/history" />
          <UButton v-if="data" color="neutral" variant="outline" icon="i-lucide-download" label="ส่งออก CSV" @click="exportCsv" />
        </div>

        <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-circle-alert" title="ไม่พบงวดนี้" />

        <p v-if="data" class="text-sm text-muted">เก็บเมื่อ {{ formatDate(data.closedAt) }} โดย {{ data.closedBy }}</p>

        <ThaiHistoryDetail v-if="data?.lottery === 'thai'" :draw="data.draw" />

        <template v-else-if="data && view">

          <section class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <UCard v-for="card in view.cards" :key="card.label" :ui="{ body: 'p-3 sm:p-5' }">
              <p class="text-xs font-semibold text-muted sm:text-sm">{{ card.label }}</p>
              <p class="my-1 text-xl font-bold leading-tight tabular-nums sm:text-2xl" :class="card.tone">{{ card.value }}</p>
              <p class="text-xs text-muted">{{ card.sub }}</p>
            </UCard>
          </section>

          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <template #header>
              <h2 class="text-base font-semibold text-highlighted sm:text-lg">สรุปรายลูกค้า</h2>
            </template>
            <UTable :data="view.customers" :columns="customerColumns" empty="ไม่มีโพย">
              <template #name-cell="{ row }"><strong>{{ row.original.name }}</strong></template>
              <template #gross-cell="{ row }">{{ fmt(row.original.gross) }}</template>
              <template #net-cell="{ row }">{{ fmt(row.original.net) }}</template>
              <template #win-cell="{ row }">{{ fmt(row.original.win) }}</template>
              <template #slip-cell="{ row }"><CopySlipButton :draw="data.draw" :customer="row.original.name" /></template>
            </UTable>
          </UCard>

          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <template #header>
              <h2 class="text-base font-semibold text-highlighted sm:text-lg">โพยทั้งหมด ({{ data.draw.bets.length }})</h2>
            </template>
            <UTable :data="data.draw.bets" :columns="betColumns" empty="ไม่มีโพย" sticky class="max-h-[480px]">
              <template #number-cell="{ row }"><UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge></template>
              <template #topAmount-cell="{ row }">{{ fmt(row.original.topAmount) }}</template>
              <template #bottomAmount-cell="{ row }">{{ fmt(row.original.bottomAmount) }}</template>
              <template #customer-cell="{ row }">{{ row.original.customer || DEFAULT_CUSTOMER }}</template>
              <template #createdBy-cell="{ row }"><span class="text-muted">{{ row.original.createdBy || '-' }}</span></template>
            </UTable>
          </UCard>
        </template>
      </div>
    </template>
  </UDashboardPanel>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { calculateBook, settleDraw } from '#shared/lotto/engine'
import type { Draw, SavedBet } from '#shared/lotto/state'
import { buildThaiCsv, calculateThaiBook } from '#shared/lotto/thai/engine'
import type { ThaiDraw } from '#shared/lotto/thai/state'
import { buildCsv, csvFileName, customerSummary, DEFAULT_CUSTOMER, fmt, fmtSigned } from '~/lib/draw-view'

const route = useRoute()
type HistoryDetail = { id: number, closedAt: number, closedBy: string } & ({ lottery: 'lao', draw: Draw } | { lottery: 'thai', draw: ThaiDraw })
const { data, error } = useFetch<HistoryDetail>(() => `/api/history/${route.params.id}`)
useHead({ title: () => (data.value ? `${data.value.lottery === 'thai' ? 'หวยไทย' : 'หวยลาว'} · งวด ${data.value.draw.drawName}` : 'ประวัติงวด') })

const formatDate = (ms: number) => new Date(ms).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })

const view = computed(() => {
  if (data.value?.lottery !== 'lao') return null
  const draw = data.value.draw
  const book = calculateBook(draw.bets, draw.settings, draw.layoffs)
  const settlement = settleDraw(book, draw.winTop, draw.winBottom, draw.bets)
  const t = book.totals
  const payout = settlement?.totalPayout ?? 0
  const profit = t.netHeldIncome - payout
  const wins = new Map((settlement?.customerBreakdown ?? []).map(c => [c.customer, c.totalWinPayout]))
  return {
    book,
    cards: [
      { label: 'ยอดรับรวม', value: `${fmt(t.grossTotal)} ฿`, sub: `บน ${fmt(t.grossTop)} ฿ | ล่าง ${fmt(t.grossBottom)} ฿`, tone: 'text-highlighted' },
      { label: 'ยอดรับสุทธิในมือ', value: `${fmt(t.netHeldIncome)} ฿`, sub: `หักส่วนลด ${fmt(t.discountAmount)} ฿ | ตัดส่งสุทธิ ${fmt(t.netLayoffCost)} ฿`, tone: 'text-highlighted' },
      { label: 'ผลรางวัล', value: settlement ? `บน ${settlement.winTop || '-'} · ล่าง ${settlement.winBottom || '-'}` : 'ยังไม่ออกผล', sub: `จ่ายรางวัล ${fmt(payout)} ฿`, tone: 'text-highlighted' },
      { label: 'กำไร / ขาดทุน', value: fmtSigned(profit), sub: settlement ? 'หลังจ่ายรางวัล' : 'ยังไม่ออกผล (ยอดในมือ)', tone: profit >= 0 ? 'text-success' : 'text-error' }
    ],
    customers: customerSummary(draw.bets, draw.settings.discountPercent).map(c => ({ ...c, win: wins.get(c.name) ?? 0 }))
  }
})

const right = { class: { th: 'text-right', td: 'text-right tabular-nums' } }
const customerColumns: TableColumn<{ name: string, gross: number, net: number, win: number }>[] = [
  { accessorKey: 'name', header: 'ลูกค้า / สาย' },
  { accessorKey: 'gross', header: 'ยอดแทงรวม', meta: right },
  { accessorKey: 'net', header: 'หักส่วนลด', meta: right },
  { accessorKey: 'win', header: 'ถูกรางวัล', meta: right },
  { id: 'slip', header: '', meta: { class: { td: 'text-right' } } }
]
const betColumns: TableColumn<SavedBet>[] = [
  { accessorKey: 'number', header: 'เลข' },
  { accessorKey: 'topAmount', header: 'บน', meta: right },
  { accessorKey: 'bottomAmount', header: 'ล่าง', meta: right },
  { accessorKey: 'customer', header: 'ลูกค้า' },
  { accessorKey: 'createdBy', header: 'คนคีย์' }
]

const exportCsv = () => {
  const current = data.value
  if (!current) return
  const csv = current.lottery === 'thai'
    ? buildThaiCsv(calculateThaiBook(current.draw.bets, current.draw.settings, current.draw.layoffs))
    : view.value ? buildCsv(view.value.book) : ''
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
  const link = document.createElement('a')
  link.href = url
  link.download = current.lottery === 'thai' ? `thai-lotto-${current.draw.drawName.replace(/[/\\:*?"<>|]/g, '-')}.csv` : csvFileName(current.draw.drawName)
  link.click()
  URL.revokeObjectURL(url)
}
</script>
