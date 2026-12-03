<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-highlighted sm:text-lg">วิเคราะห์ความเสี่ยงทุกเลข (00–99)</h2>
          <p class="mt-0.5 text-xs text-muted sm:text-sm">{{ thresholdText }}</p>
        </div>
        <UTabs v-model="controls.riskView" :items="views" :content="false" size="sm" />
      </div>
    </template>

    <div v-if="controls.riskView === 'table'" class="space-y-3">
      <div class="flex flex-wrap items-center gap-4">
        <UCheckbox v-model="controls.onlyActive" label="แสดงเฉพาะเลขที่มีคนแทง" />
        <UCheckbox v-model="controls.onlyRisky" label="เฉพาะเลขเกินเพดาน (ต้องตัดส่ง)" />
        <USelect v-model="controls.riskSort" :items="sortOptions" class="w-64" />
      </div>
      <UTable :data="rows" :columns="riskColumns" empty="ไม่พบตัวเลขตามเงื่อนไขที่เลือก" sticky class="max-h-[520px]">
        <template #number-cell="{ row }">
          <div class="flex items-center gap-1">
            <UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge>
            <UBadge v-if="row.original.isClosedTop || row.original.isClosedBottom" color="error" variant="soft" size="sm">ปิด</UBadge>
            <UBadge v-else-if="row.original.isHalfTop || row.original.isHalfBottom" color="warning" variant="soft" size="sm">อั้น ½</UBadge>
          </div>
        </template>
        <template #betTop-cell="{ row }">
          {{ fmt(row.original.betTop) }}<span v-if="row.original.layoffTop > 0" class="text-muted"> ({{ fmt(row.original.heldTop) }})</span>
        </template>
        <template #payoutIfTop-cell="{ row }">{{ fmt(row.original.payoutIfTop) }}</template>
        <template #pnlIfTopOnly-cell="{ row }">
          <span :class="row.original.pnlIfTopOnly >= 0 ? 'text-success' : 'text-error'">{{ fmtSigned(row.original.pnlIfTopOnly) }}</span>
        </template>
        <template #betBottom-cell="{ row }">
          {{ fmt(row.original.betBottom) }}<span v-if="row.original.layoffBottom > 0" class="text-muted"> ({{ fmt(row.original.heldBottom) }})</span>
        </template>
        <template #payoutIfBottom-cell="{ row }">{{ fmt(row.original.payoutIfBottom) }}</template>
        <template #pnlIfBottomOnly-cell="{ row }">
          <span :class="row.original.pnlIfBottomOnly >= 0 ? 'text-success' : 'text-error'">{{ fmtSigned(row.original.pnlIfBottomOnly) }}</span>
        </template>
        <template #suggest-cell="{ row }">
          <div class="flex justify-end gap-1">
            <UButton v-if="row.original.suggestedLayoffTop > 0" size="xs" color="warning" :label="`บน ${fmt(row.original.suggestedLayoffTop)}`" @click="quickLayoff(row.original.number, 'top', row.original.suggestedLayoffTop)" />
            <UButton v-if="row.original.suggestedLayoffBottom > 0" size="xs" color="warning" :label="`ล่าง ${fmt(row.original.suggestedLayoffBottom)}`" @click="quickLayoff(row.original.number, 'bottom', row.original.suggestedLayoffBottom)" />
            <span v-if="!row.original.suggestedLayoffTop && !row.original.suggestedLayoffBottom" class="text-muted">-</span>
          </div>
        </template>
      </UTable>
      <p class="text-xs text-muted">
        * ผลได้เสียบน / ล่าง คำนวณจาก (ยอดรับสุทธิในมือ − ยอดจ่ายฝั่งนั้น) หากทั้งบนและล่างออกเลขที่แทงหนักพร้อมกัน ให้ดูยอด <strong>Worst Case</strong> ด้านบน
      </p>
    </div>

    <div v-else-if="controls.riskView === 'grid'" class="space-y-3">
      <div class="flex flex-wrap gap-2">
        <UBadge v-for="item in legend" :key="item.level" :color="heatColor[item.level]" variant="subtle">{{ item.label }}</UBadge>
      </div>
      <div class="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
        <UButton
          v-for="row in book.rows"
          :key="row.number"
          :color="heatColor[heatLevel(row, book.totals)]"
          :variant="controls.selectedGridNumber === row.number ? 'solid' : 'subtle'"
          class="flex-col gap-0 py-1.5"
          block
          @click="controls.selectedGridNumber = row.number"
        >
          <span class="text-sm font-bold">{{ row.number }}</span>
          <span class="text-[11px] tabular-nums opacity-80">{{ row.heldTop + row.heldBottom > 0 ? fmt(row.heldTop + row.heldBottom) : '-' }}</span>
        </UButton>
      </div>
      <UAlert
        v-if="selected"
        color="neutral"
        variant="subtle"
        :title="`เลข ${selected.number}`"
        :description="`บน: แทง ${fmt(selected.betTop)} (ถือ ${fmt(selected.heldTop)}) → จ่าย ${fmt(selected.payoutIfTop)} ฿ | ล่าง: แทง ${fmt(selected.betBottom)} (ถือ ${fmt(selected.heldBottom)}) → จ่าย ${fmt(selected.payoutIfBottom)} ฿`"
        :actions="selectedActions"
      />
    </div>

    <UTable v-else :data="customers" :columns="customerColumns" empty="ยังไม่มีข้อมูลลูกค้า">
      <template #name-cell="{ row }"><strong>{{ row.original.name }}</strong></template>
      <template #gross-cell="{ row }">{{ fmt(row.original.gross) }}</template>
      <template #net-cell="{ row }">{{ fmt(row.original.net) }}</template>
      <template #top-cell="{ row }">{{ fmt(row.original.top) }}</template>
      <template #bottom-cell="{ row }">{{ fmt(row.original.bottom) }}</template>
      <template #slip-cell="{ row }"><CopySlipButton :draw="draw" :customer="row.original.name" /></template>
    </UTable>
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn, TabsItem } from '@nuxt/ui'
import type { RiskRow } from '#shared/lotto/engine'
import { customerSummary, fmt, fmtSigned, heatLevel, riskRows, uid, type CustomerSummary, type HeatLevel, type RiskSort } from '~/lib/draw-view'
import type { RiskView } from '~/composables/useLottoControls'

const { draw, book, save } = useDraw()
const controls = useLottoControls()
const confirm = useConfirmDialog()

const views: (TabsItem & { value: RiskView })[] = [
  { label: 'ตารางความเสี่ยง', value: 'table' },
  { label: 'ผัง 00–99', value: 'grid' },
  { label: 'สรุปรายลูกค้า', value: 'customers' }
]
const sortOptions: { value: RiskSort, label: string }[] = [
  { value: 'maxPayout', label: 'เรียงตามยอดจ่ายสูงสุด (เสี่ยงสุด)' },
  { value: 'topPayout', label: 'เรียงตามจ่ายฝั่งบนสูงสุด' },
  { value: 'bottomPayout', label: 'เรียงตามจ่ายฝั่งล่างสูงสุด' },
  { value: 'number', label: 'เรียงตามเลข 00–99' }
]

const thresholdText = computed(() => {
  const t = book.value.totals
  const s = draw.value.settings
  return s.maxBudgetTop > 0 || s.maxBudgetBottom > 0
    ? `เพดานบน ${fmt(t.thresholdTop)} ฿ / เพดานล่าง ${fmt(t.thresholdBottom)} ฿`
    : `เทียบกับยอดรับสุทธิในมือ (${fmt(t.netHeldIncome)} ฿)`
})

const rows = computed(() => riskRows(book.value, { onlyActive: controls.value.onlyActive, onlyRisky: controls.value.onlyRisky, sort: controls.value.riskSort }))
const customers = computed(() => customerSummary(draw.value.bets, book.value.settings.discountPercent))

const right = { class: { th: 'text-right', td: 'text-right tabular-nums' } }
const riskColumns: TableColumn<RiskRow>[] = [
  { accessorKey: 'number', header: 'เลข' },
  { accessorKey: 'betTop', header: 'แทงบน (เหลือ)', meta: right },
  { accessorKey: 'payoutIfTop', header: 'จ่ายถ้าออกบน', meta: right },
  { accessorKey: 'pnlIfTopOnly', header: 'ผลได้เสียบน*', meta: right },
  { accessorKey: 'betBottom', header: 'แทงล่าง (เหลือ)', meta: right },
  { accessorKey: 'payoutIfBottom', header: 'จ่ายถ้าออกล่าง', meta: right },
  { accessorKey: 'pnlIfBottomOnly', header: 'ผลได้เสียล่าง*', meta: right },
  { id: 'suggest', header: 'แนะนำตัดส่ง', meta: right }
]
const customerColumns: TableColumn<CustomerSummary>[] = [
  { accessorKey: 'name', header: 'ลูกค้า / สาย' },
  { accessorKey: 'gross', header: 'ยอดแทงรวม', meta: right },
  { accessorKey: 'net', header: 'หักส่วนลด (รับจริง)', meta: right },
  { accessorKey: 'top', header: 'บน', meta: right },
  { accessorKey: 'bottom', header: 'ล่าง', meta: right },
  { id: 'slip', header: '', meta: { class: { td: 'text-right' } } }
]

const heatColor: Record<HeatLevel, 'neutral' | 'success' | 'warning' | 'error'> = { empty: 'neutral', safe: 'success', warn: 'warning', danger: 'error' }
const legend: { level: HeatLevel, label: string }[] = [
  { level: 'empty', label: 'ยังไม่มีคนแทง' },
  { level: 'safe', label: 'ปลอดภัย (กำไร)' },
  { level: 'warn', label: 'ใกล้เพดาน (≥70%)' },
  { level: 'danger', label: 'เกินเพดาน (ขาดทุน)' }
]
const selected = computed(() => controls.value.selectedGridNumber ? book.value.byNumber[controls.value.selectedGridNumber] : undefined)

const selectedActions = computed(() => {
  const row = selected.value
  if (!row) return []
  return [
    ...(row.suggestedLayoffTop > 0 ? [{ label: `ตัดส่งบน ${fmt(row.suggestedLayoffTop)}`, color: 'warning' as const, onClick: () => quickLayoff(row.number, 'top', row.suggestedLayoffTop) }] : []),
    ...(row.suggestedLayoffBottom > 0 ? [{ label: `ตัดส่งล่าง ${fmt(row.suggestedLayoffBottom)}`, color: 'warning' as const, onClick: () => quickLayoff(row.number, 'bottom', row.suggestedLayoffBottom) }] : [])
  ]
})

const quickLayoff = async (number: string, side: 'top' | 'bottom', amount: number) => {
  if (amount <= 0) return
  const label = side === 'top' ? 'บน' : 'ล่าง'
  if (!await confirm({ title: 'ยืนยันตัดส่งออก', description: `เลข ${number} ฝั่ง${label} จำนวน ${fmt(amount)} บาท` })) return
  draw.value.layoffs.push({ id: uid(), number, topAmount: side === 'top' ? amount : 0, bottomAmount: side === 'bottom' ? amount : 0 })
  save()
}
</script>
