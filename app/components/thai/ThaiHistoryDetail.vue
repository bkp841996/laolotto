<template>
  <div class="space-y-4 sm:space-y-6" data-lottery="thai">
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
        <template #slip-cell="{ row }"><CopySlipButton lottery="thai" :draw="draw" :customer="row.original.name" /></template>
      </UTable>
    </UCard>

    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">โพยทั้งหมด ({{ draw.bets.length }})</h2>
      </template>
      <UTable :data="draw.bets" :columns="betColumns" empty="ไม่มีโพย" sticky class="max-h-[480px]">
        <template #type-cell="{ row }"><UBadge color="neutral" variant="outline" size="sm">{{ THAI_TYPE_LABELS[row.original.type] }}</UBadge></template>
        <template #number-cell="{ row }"><UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge></template>
        <template #amount-cell="{ row }">{{ fmt(row.original.amount) }}</template>
        <template #customer-cell="{ row }">{{ row.original.customer || DEFAULT_CUSTOMER }}</template>
        <template #createdBy-cell="{ row }"><span class="text-muted">{{ row.original.createdBy || '-' }}</span></template>
      </UTable>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { calculateThaiBook, DEFAULT_CUSTOMER, settleThaiDraw, thaiCustomerSummary } from '#shared/lotto/thai/engine'
import { THAI_TYPE_LABELS, type ThaiBet, type ThaiDraw } from '#shared/lotto/thai/state'
import { fmt, fmtSigned } from '~/lib/draw-view'

const props = defineProps<{ draw: ThaiDraw }>()

const view = computed(() => {
  const book = calculateThaiBook(props.draw.bets, props.draw.settings, props.draw.layoffs)
  const settlement = settleThaiDraw(props.draw)
  const t = book.totals
  const payout = settlement?.totalPayout ?? 0
  const profit = t.netHeldIncome - payout
  const wins = new Map((settlement?.customerBreakdown ?? []).map(c => [c.customer, c.win]))
  const w = settlement?.winners
  return {
    book,
    cards: [
      { label: 'ยอดรับรวม', value: `${fmt(t.grossTotal)} ฿`, sub: `${props.draw.bets.length} รายการ`, tone: 'text-highlighted' },
      { label: 'ยอดรับสุทธิในมือ', value: `${fmt(t.netHeldIncome)} ฿`, sub: `หักส่วนลด ${fmt(t.discountAmount)} ฿ | ตัดส่งสุทธิ ${fmt(t.netLayoffCost)} ฿`, tone: 'text-highlighted' },
      { label: 'ผลรางวัล', value: w ? `3 ตัวบน ${w.top3 || '-'}` : 'ยังไม่ออกผล', sub: w ? `ล่าง ${w.bottom2 || '-'} · หน้า ${w.front3.join(', ') || '-'} · ท้าย ${w.back3.join(', ') || '-'}` : '', tone: 'text-highlighted' },
      { label: 'กำไร / ขาดทุน', value: fmtSigned(profit), sub: settlement ? `จ่ายรางวัล ${fmt(payout)} ฿` : 'ยังไม่ออกผล (ยอดในมือ)', tone: profit >= 0 ? 'text-success' : 'text-error' }
    ],
    customers: thaiCustomerSummary(props.draw.bets, props.draw.settings.discountPercent).map(c => ({ ...c, win: wins.get(c.name) ?? 0 }))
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
const betColumns: TableColumn<ThaiBet>[] = [
  { accessorKey: 'type', header: 'ประเภท' },
  { accessorKey: 'number', header: 'เลข' },
  { accessorKey: 'amount', header: 'ราคา', meta: right },
  { accessorKey: 'customer', header: 'ลูกค้า' },
  { accessorKey: 'createdBy', header: 'คนคีย์' }
]

</script>
