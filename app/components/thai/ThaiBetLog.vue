<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">รายการโพยล่าสุด ({{ draw.bets.length }})</h2>
        <UInput v-model="filter" icon="i-lucide-search" placeholder="ค้นหาเลข / ลูกค้า / ประเภท" size="sm" class="w-56" />
      </div>
    </template>
    <UTable :data="rows" :columns="columns" empty="ยังไม่มีรายการโพย" sticky class="max-h-[420px]">
      <template #type-cell="{ row }"><UBadge color="neutral" variant="outline" size="sm" class="whitespace-nowrap">{{ THAI_TYPE_LABELS[row.original.type] }}</UBadge></template>
      <template #number-cell="{ row }"><UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge></template>
      <template #amount-cell="{ row }">{{ fmt(row.original.amount) }}</template>
      <template #customer-cell="{ row }">{{ row.original.customer || DEFAULT_CUSTOMER }}</template>
      <template #createdBy-cell="{ row }"><span class="text-muted">{{ row.original.createdBy || '-' }}</span></template>
      <template #actions-cell="{ row }">
        <UButton size="xs" color="error" variant="outline" label="ลบ" :disabled="draw.closed" @click="remove(row.original.id)" />
      </template>
    </UTable>
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { DEFAULT_CUSTOMER } from '#shared/lotto/thai/engine'
import { THAI_TYPE_LABELS, type ThaiBet } from '#shared/lotto/thai/state'
import { fmt } from '~/lib/draw-view'

const { draw, save } = useThaiDraw()
const filter = ref('')
const rows = computed(() => {
  const q = filter.value.trim().toLowerCase()
  return draw.value.bets.slice().reverse()
    .filter(b => !q || b.number.includes(q) || (b.customer || '').toLowerCase().includes(q) || THAI_TYPE_LABELS[b.type].includes(q))
    .slice(0, 300)
})

const columns: TableColumn<ThaiBet>[] = [
  { accessorKey: 'type', header: 'ประเภท' },
  { accessorKey: 'number', header: 'เลข' },
  { accessorKey: 'amount', header: 'ราคา', meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } } },
  { accessorKey: 'customer', header: 'ลูกค้า' },
  { accessorKey: 'createdBy', header: 'คนคีย์' },
  { id: 'actions', header: '', meta: { class: { td: 'text-right' } } }
]

const remove = (id: string) => {
  draw.value.bets = draw.value.bets.filter(b => b.id !== id)
  save()
}
</script>
