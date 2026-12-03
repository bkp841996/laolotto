<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">รายการโพยล่าสุด ({{ draw.bets.length }})</h2>
        <UInput v-model="filter" icon="i-lucide-search" placeholder="ค้นหาเลข / ลูกค้า..." size="sm" class="w-48" />
      </div>
    </template>
    <UTable :data="rows" :columns="columns" empty="ยังไม่มีรายการโพย" sticky class="max-h-[420px]">
      <template #number-cell="{ row }">
        <UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge>
      </template>
      <template #topAmount-cell="{ row }">{{ fmt(row.original.topAmount) }}</template>
      <template #bottomAmount-cell="{ row }">{{ fmt(row.original.bottomAmount) }}</template>
      <template #customer-cell="{ row }">{{ row.original.customer || DEFAULT_CUSTOMER }}</template>
      <template #createdBy-cell="{ row }">
        <span class="text-muted">{{ row.original.createdBy || '-' }}</span>
      </template>
      <template #actions-cell="{ row }">
        <UButton size="xs" color="error" variant="outline" label="ลบ" :disabled="draw.closed" @click="remove(row.original.id)" />
      </template>
    </UTable>
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { SavedBet } from '#shared/lotto/state'
import { DEFAULT_CUSTOMER, filterBets, fmt } from '~/lib/draw-view'

const { draw, save } = useDraw()
const filter = ref('')
const rows = computed(() => filterBets(draw.value.bets, filter.value))

const columns: TableColumn<SavedBet>[] = [
  { accessorKey: 'number', header: 'เลข' },
  { accessorKey: 'topAmount', header: 'บน', meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } } },
  { accessorKey: 'bottomAmount', header: 'ล่าง', meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } } },
  { accessorKey: 'customer', header: 'ลูกค้า' },
  { accessorKey: 'createdBy', header: 'คนคีย์' },
  { id: 'actions', header: '', meta: { class: { td: 'text-right' } } }
]

const remove = (id: string) => {
  draw.value.bets = draw.value.bets.filter(b => b.id !== id)
  save()
}
</script>
