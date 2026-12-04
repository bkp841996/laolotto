<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-highlighted sm:text-lg">วิเคราะห์ความเสี่ยง</h2>
          <p class="mt-0.5 text-xs text-muted sm:text-sm">เทียบยอดจ่ายกับยอดรับสุทธิในมือ ({{ fmt(book.totals.netHeldIncome) }} ฿)</p>
        </div>
        <UTabs v-model="view" :items="views" :content="false" size="sm" />
      </div>
    </template>

    <div v-if="view === 'top'" class="space-y-2">
      <p class="text-xs text-muted">3 ตัวบน + โต๊ดทั้งกลุ่มเลขสลับ + 2 ตัวบน (2 ตัวท้าย) ออกจากรางวัลที่ 1 ใบเดียวกัน — แสดงเฉพาะเลขที่มียอดจ่าย</p>
      <UTable :data="topRows" :columns="topColumns" empty="ยังไม่มีโพย 3 ตัวบน / โต๊ด / 2 ตัวบน" sticky class="max-h-[520px]">
        <template #number-cell="{ row }"><UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge></template>
        <template #top3-cell="{ row }">{{ fmt(row.original.top3) }}</template>
        <template #tod3-cell="{ row }">{{ fmt(row.original.tod3) }}</template>
        <template #top2-cell="{ row }">{{ fmt(row.original.top2) }}</template>
        <template #payout-cell="{ row }"><strong>{{ fmt(row.original.payout) }}</strong></template>
        <template #pnl-cell="{ row }"><span :class="row.original.pnl >= 0 ? 'text-success' : 'text-error'">{{ fmtSigned(row.original.pnl) }}</span></template>
      </UTable>
    </div>

    <UTable v-else-if="view === 'bottom'" :data="numberRows(['bottom2'])" :columns="numberColumns" empty="ยังไม่มีโพย 2 ตัวล่าง" sticky class="max-h-[520px]">
      <template #type-cell="{ row }">{{ THAI_TYPE_LABELS[row.original.type] }}</template>
      <template #number-cell="{ row }"><UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge></template>
      <template #bet-cell="{ row }">{{ fmt(row.original.bet) }}<span v-if="row.original.layoff" class="text-muted"> ({{ fmt(row.original.held) }})</span></template>
      <template #payout-cell="{ row }">{{ fmt(row.original.payout) }}</template>
      <template #pnl-cell="{ row }"><span :class="row.original.pnl >= 0 ? 'text-success' : 'text-error'">{{ fmtSigned(row.original.pnl) }}</span></template>
    </UTable>

    <div v-else-if="view === 'frontBack'" class="space-y-2">
      <p class="text-xs text-muted">3 ตัวหน้า / 3 ตัวท้าย ออกอย่างละ 2 เลข — กรณีเลวร้ายคือ 2 เลขที่จ่ายมากที่สุดออกพร้อมกัน</p>
      <UTable :data="numberRows(['front3', 'back3'])" :columns="numberColumns" empty="ยังไม่มีโพย 3 ตัวหน้า / ท้าย" sticky class="max-h-[520px]">
        <template #type-cell="{ row }">{{ THAI_TYPE_LABELS[row.original.type] }}</template>
        <template #number-cell="{ row }"><UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge></template>
        <template #bet-cell="{ row }">{{ fmt(row.original.bet) }}<span v-if="row.original.layoff" class="text-muted"> ({{ fmt(row.original.held) }})</span></template>
        <template #payout-cell="{ row }">{{ fmt(row.original.payout) }}</template>
        <template #pnl-cell="{ row }"><span :class="row.original.pnl >= 0 ? 'text-success' : 'text-error'">{{ fmtSigned(row.original.pnl) }}</span></template>
      </UTable>
    </div>

    <UTable v-else :data="customers" :columns="customerColumns" empty="ยังไม่มีข้อมูลลูกค้า">
      <template #name-cell="{ row }"><strong>{{ row.original.name }}</strong></template>
      <template #gross-cell="{ row }">{{ fmt(row.original.gross) }}</template>
      <template #net-cell="{ row }">{{ fmt(row.original.net) }}</template>
      <template #types-cell="{ row }">
        <span class="text-xs text-muted">{{ typeBreakdown(row.original) }}</span>
      </template>
      <template #slip-cell="{ row }"><CopySlipButton lottery="thai" :draw="draw" :customer="row.original.name" /></template>
    </UTable>
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn, TabsItem } from '@nuxt/ui'
import { thaiCustomerSummary, type ThaiCustomerSummary, type ThaiNumberRow, type ThaiTopRow } from '#shared/lotto/thai/engine'
import { THAI_TYPE_LABELS, THAI_TYPES, type ThaiType } from '#shared/lotto/thai/state'
import { fmt, fmtSigned } from '~/lib/draw-view'

const { draw, book } = useThaiDraw()

const view = ref<'top' | 'bottom' | 'frontBack' | 'customers'>('top')
const views: TabsItem[] = [
  { label: '3 ตัวบนรวม', value: 'top' },
  { label: '2 ตัวล่าง', value: 'bottom' },
  { label: 'หน้า / ท้าย', value: 'frontBack' },
  { label: 'รายลูกค้า', value: 'customers' }
]

const topRows = computed(() => book.value.topRows.filter(r => r.payout > 0).sort((a, b) => b.payout - a.payout))
const numberRows = (types: ThaiType[]) => types.flatMap(t => book.value.rows[t]).filter(r => r.bet > 0 || r.layoff > 0).sort((a, b) => b.payout - a.payout)
const customers = computed(() => thaiCustomerSummary(draw.value.bets, draw.value.settings.discountPercent))
const typeBreakdown = (row: ThaiCustomerSummary) =>
  THAI_TYPES.filter(t => row.byType[t]).map(t => `${THAI_TYPE_LABELS[t]} ${fmt(row.byType[t])}`).join(' · ')

const right = { class: { th: 'text-right', td: 'text-right tabular-nums' } }
const topColumns: TableColumn<ThaiTopRow>[] = [
  { accessorKey: 'number', header: 'ถ้าออก' },
  { accessorKey: 'top3', header: 'จ่าย 3 ตัวบน', meta: right },
  { accessorKey: 'tod3', header: 'จ่ายโต๊ด', meta: right },
  { accessorKey: 'top2', header: 'จ่าย 2 ตัวบน', meta: right },
  { accessorKey: 'payout', header: 'รวมจ่าย', meta: right },
  { accessorKey: 'pnl', header: 'ผลได้เสีย*', meta: right }
]
const numberColumns: TableColumn<ThaiNumberRow>[] = [
  { accessorKey: 'type', header: 'ประเภท' },
  { accessorKey: 'number', header: 'เลข' },
  { accessorKey: 'bet', header: 'แทง (เหลือ)', meta: right },
  { accessorKey: 'payout', header: 'จ่ายถ้าออก', meta: right },
  { accessorKey: 'pnl', header: 'ผลได้เสีย*', meta: right }
]
const customerColumns: TableColumn<ThaiCustomerSummary>[] = [
  { accessorKey: 'name', header: 'ลูกค้า / สาย' },
  { accessorKey: 'gross', header: 'ยอดแทงรวม', meta: right },
  { accessorKey: 'net', header: 'หักส่วนลด', meta: right },
  { id: 'types', header: 'แยกประเภท' },
  { id: 'slip', header: '', meta: { class: { td: 'text-right' } } }
]
</script>
