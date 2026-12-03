<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">ตรวจผลรางวัล & สรุปผลได้ผลเสียสุทธิ</h2>
        <span class="text-xs text-muted">กรอกเลข 4 หลัก หรือกรอก 2 ตัวบน–ล่างโดยตรง</span>
      </div>
    </template>

    <div class="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1.3fr_1fr_1fr_auto]">
      <UFormField label="ผล 4 หลัก (แยกอัตโนมัติ)" class="col-span-2 sm:col-span-1">
        <UInput :model-value="draw.result4" maxlength="4" inputmode="numeric" placeholder="เช่น 1234" size="xl" class="w-full" :ui="{ base: 'text-center font-bold' }" @update:model-value="setResult4" />
      </UFormField>
      <UFormField label="2 ตัวบน (2 ตัวท้าย)">
        <UInput :model-value="draw.winTop" maxlength="2" inputmode="numeric" placeholder="เช่น 34" size="xl" color="info" highlight class="w-full" :ui="{ base: 'text-center font-bold' }" @update:model-value="v => setWin('winTop', v)" />
      </UFormField>
      <UFormField label="2 ตัวล่าง (2 ตัวหน้า)">
        <UInput :model-value="draw.winBottom" maxlength="2" inputmode="numeric" placeholder="เช่น 12" size="xl" color="success" highlight class="w-full" :ui="{ base: 'text-center font-bold' }" @update:model-value="v => setWin('winBottom', v)" />
      </UFormField>
      <UButton color="neutral" variant="outline" size="xl" label="ล้างผล" class="col-span-2 justify-center sm:col-span-1" @click="clearResult" />
    </div>

    <div v-if="settlement" class="mt-4 space-y-3">
      <UAlert
        :color="settlement.netProfit >= 0 ? 'success' : 'error'"
        variant="subtle"
        :icon="settlement.netProfit >= 0 ? 'i-lucide-trending-up' : 'i-lucide-trending-down'"
        :title="`ผลประกอบการงวดนี้: เจ้ามือ${settlement.netProfit >= 0 ? 'กำไร' : 'ขาดทุน'} ${fmtSigned(settlement.netProfit)}`"
      >
        <template #description>
          <div class="grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
            <span>ยอดรับสุทธิในมือ: <strong>{{ fmt(settlement.netHeldIncome) }} ฿</strong></span>
            <span>จ่าย 2 ตัวบน ({{ settlement.winTop || '--' }}): <strong>{{ fmt(settlement.payoutTop) }} ฿</strong></span>
            <span>จ่าย 2 ตัวล่าง ({{ settlement.winBottom || '--' }}): <strong>{{ fmt(settlement.payoutBottom) }} ฿</strong></span>
            <span>รวมยอดจ่ายรางวัล: <strong>{{ fmt(settlement.totalPayout) }} ฿</strong></span>
          </div>
        </template>
      </UAlert>

      <UTable v-if="settlement.customerBreakdown.length" :data="settlement.customerBreakdown" :columns="columns">
        <template #customer-cell="{ row }"><strong>{{ row.original.customer }}</strong></template>
        <template #netPaidByCustomer-cell="{ row }">{{ fmt(row.original.netPaidByCustomer) }}</template>
        <template #winTopPayout-cell="{ row }">{{ fmt(row.original.winTopPayout) }}</template>
        <template #winBottomPayout-cell="{ row }">{{ fmt(row.original.winBottomPayout) }}</template>
        <template #housePnlFromCustomer-cell="{ row }">
          <span :class="row.original.housePnlFromCustomer >= 0 ? 'text-success' : 'text-error'">{{ fmtSigned(row.original.housePnlFromCustomer) }}</span>
        </template>
        <template #slip-cell="{ row }"><CopySlipButton :draw="draw" :customer="row.original.customer" /></template>
      </UTable>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { digitsOnly, fmt, fmtSigned, splitResult4 } from '~/lib/draw-view'

const { draw, settlement, save } = useDraw()

const setResult4 = (value: string | number) => {
  const cleaned = digitsOnly(String(value), 4)
  draw.value.result4 = cleaned
  const split = splitResult4(cleaned)
  if (split) Object.assign(draw.value, split)
  save()
}

const setWin = (key: 'winTop' | 'winBottom', value: string | number) => {
  draw.value[key] = digitsOnly(String(value), 2)
  save()
}

const clearResult = () => {
  Object.assign(draw.value, { result4: '', winTop: '', winBottom: '' })
  save()
}

type Breakdown = NonNullable<typeof settlement.value>['customerBreakdown'][number]
const right = { class: { th: 'text-right', td: 'text-right tabular-nums' } }
const columns: TableColumn<Breakdown>[] = [
  { accessorKey: 'customer', header: 'ลูกค้า / สาย' },
  { accessorKey: 'netPaidByCustomer', header: 'ยอดสุทธิที่เก็บได้', meta: right },
  { accessorKey: 'winTopPayout', header: 'ถูกรางวัลบน', meta: right },
  { accessorKey: 'winBottomPayout', header: 'ถูกรางวัลล่าง', meta: right },
  { accessorKey: 'housePnlFromCustomer', header: 'เจ้ามือได้/เสีย', meta: right },
  { id: 'slip', header: '', meta: { class: { td: 'text-right' } } }
]
</script>
