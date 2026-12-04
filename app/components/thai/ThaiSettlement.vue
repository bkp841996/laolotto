<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">ตรวจผลรางวัล & สรุปผลได้ผลเสีย</h2>
        <span class="text-xs text-muted">3 ตัวบน / 2 ตัวบน แยกจากรางวัลที่ 1 ให้อัตโนมัติ</span>
      </div>
    </template>

    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <UFormField label="รางวัลที่ 1 (6 หลัก)" class="col-span-2">
        <UInput :model-value="draw.results.first" maxlength="6" inputmode="numeric" placeholder="เช่น 123456" size="xl" class="w-full" :ui="{ base: 'text-center font-bold tracking-widest' }" @update:model-value="v => setField('first', v, 6)" />
      </UFormField>
      <UFormField label="2 ตัวล่าง" class="col-span-2 lg:col-span-1">
        <UInput :model-value="draw.results.bottom2" maxlength="2" inputmode="numeric" placeholder="เช่น 78" size="xl" class="w-full" :ui="{ base: 'text-center font-bold' }" @update:model-value="v => setField('bottom2', v, 2)" />
      </UFormField>
      <div class="col-span-2 flex items-end lg:col-span-1">
        <UButton color="neutral" variant="outline" size="xl" label="ล้างผล" block @click="clearResults" />
      </div>
      <UFormField v-for="i in [0, 1]" :key="`f${i}`" :label="`3 ตัวหน้า ชุดที่ ${i + 1}`">
        <UInput :model-value="draw.results.front3[i]" maxlength="3" inputmode="numeric" placeholder="000" class="w-full" :ui="{ base: 'text-center font-bold' }" @update:model-value="v => setPair('front3', i, v)" />
      </UFormField>
      <UFormField v-for="i in [0, 1]" :key="`b${i}`" :label="`3 ตัวท้าย ชุดที่ ${i + 1}`">
        <UInput :model-value="draw.results.back3[i]" maxlength="3" inputmode="numeric" placeholder="000" class="w-full" :ui="{ base: 'text-center font-bold' }" @update:model-value="v => setPair('back3', i, v)" />
      </UFormField>
    </div>

    <div v-if="settlement" class="mt-4 space-y-3">
      <div class="flex flex-wrap gap-2 text-sm">
        <UBadge color="neutral" variant="subtle">3 ตัวบน {{ settlement.winners.top3 || '-' }}</UBadge>
        <UBadge color="neutral" variant="subtle">2 ตัวบน {{ settlement.winners.top2 || '-' }}</UBadge>
        <UBadge color="neutral" variant="subtle">2 ตัวล่าง {{ settlement.winners.bottom2 || '-' }}</UBadge>
        <UBadge color="neutral" variant="subtle">หน้า {{ settlement.winners.front3.join(', ') || '-' }}</UBadge>
        <UBadge color="neutral" variant="subtle">ท้าย {{ settlement.winners.back3.join(', ') || '-' }}</UBadge>
      </div>
      <UAlert
        :color="settlement.netProfit >= 0 ? 'success' : 'error'"
        variant="subtle"
        :icon="settlement.netProfit >= 0 ? 'i-lucide-trending-up' : 'i-lucide-trending-down'"
        :title="`ผลประกอบการงวดนี้: เจ้ามือ${settlement.netProfit >= 0 ? 'กำไร' : 'ขาดทุน'} ${fmtSigned(settlement.netProfit)}`"
      >
        <template #description>
          <div class="grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
            <span>ยอดรับสุทธิในมือ: <strong>{{ fmt(settlement.netHeldIncome) }} ฿</strong></span>
            <span>รวมจ่ายรางวัล: <strong>{{ fmt(settlement.totalPayout) }} ฿</strong></span>
            <span v-for="type in paidTypes" :key="type">จ่าย{{ THAI_TYPE_LABELS[type] }}: <strong>{{ fmt(settlement.payoutByType[type]) }} ฿</strong></span>
          </div>
        </template>
      </UAlert>

      <UTable v-if="settlement.customerBreakdown.length" :data="settlement.customerBreakdown" :columns="columns">
        <template #customer-cell="{ row }"><strong>{{ row.original.customer }}</strong></template>
        <template #net-cell="{ row }">{{ fmt(row.original.net) }}</template>
        <template #win-cell="{ row }">{{ fmt(row.original.win) }}</template>
        <template #housePnl-cell="{ row }">
          <span :class="row.original.housePnl >= 0 ? 'text-success' : 'text-error'">{{ fmtSigned(row.original.housePnl) }}</span>
        </template>
        <template #slip-cell="{ row }"><CopySlipButton lottery="thai" :draw="draw" :customer="row.original.customer" /></template>
      </UTable>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { ThaiCustomerSettlement } from '#shared/lotto/thai/engine'
import { THAI_TYPE_LABELS, THAI_TYPES } from '#shared/lotto/thai/state'
import { digitsOnly, fmt, fmtSigned } from '~/lib/draw-view'

const { draw, settlement, save } = useThaiDraw()

const setField = (key: 'first' | 'bottom2', value: string | number, max: number) => {
  draw.value.results = { ...draw.value.results, [key]: digitsOnly(String(value), max) }
  save()
}
const setPair = (key: 'front3' | 'back3', index: number, value: string | number) => {
  const pair: [string, string] = [...draw.value.results[key]]
  pair[index] = digitsOnly(String(value), 3)
  draw.value.results = { ...draw.value.results, [key]: pair }
  save()
}
const clearResults = () => {
  draw.value.results = { first: '', front3: ['', ''], back3: ['', ''], bottom2: '' }
  save()
}

const paidTypes = computed(() => THAI_TYPES.filter(t => (settlement.value?.payoutByType[t] ?? 0) > 0))

const right = { class: { th: 'text-right', td: 'text-right tabular-nums' } }
const columns: TableColumn<ThaiCustomerSettlement>[] = [
  { accessorKey: 'customer', header: 'ลูกค้า / สาย' },
  { accessorKey: 'net', header: 'ยอดสุทธิที่เก็บได้', meta: right },
  { accessorKey: 'win', header: 'ถูกรางวัล', meta: right },
  { accessorKey: 'housePnl', header: 'เจ้ามือได้/เสีย', meta: right },
  { id: 'slip', header: '', meta: { class: { td: 'text-right' } } }
]
</script>
