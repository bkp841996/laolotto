<template>
  <UDashboardPanel id="history">
    <template #header>
      <AppNavbar title="ประวัติงวด" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-[1440px] space-y-4 sm:space-y-6">
        <section class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <UCard v-for="card in cards" :key="card.label" :ui="{ body: 'p-3 sm:p-5' }">
            <p class="text-xs font-semibold text-muted sm:text-sm">{{ card.label }}</p>
            <p class="my-1 text-xl font-bold leading-tight tabular-nums sm:text-2xl" :class="card.tone">{{ card.value }}</p>
            <p class="text-xs text-muted">{{ card.sub }}</p>
          </UCard>
        </section>

        <UCard :ui="{ body: 'p-0 sm:p-0' }">
          <template #header>
            <h2 class="text-base font-semibold text-highlighted sm:text-lg">งวดที่ผ่านมา</h2>
            <p class="mt-0.5 text-xs text-muted sm:text-sm">งวดจะถูกเก็บที่นี่อัตโนมัติเมื่อกด "เริ่มงวดใหม่"</p>
          </template>
          <UTable :data="items ?? []" :columns="columns" :loading="pending" empty="ยังไม่มีประวัติงวด">
            <template #drawName-cell="{ row }">
              <NuxtLink :to="`/history/${row.original.id}`" class="font-semibold text-primary hover:underline">{{ row.original.drawName }}</NuxtLink>
              <p class="text-xs text-muted">{{ formatDate(row.original.closedAt) }} · {{ row.original.closedBy }}</p>
            </template>
            <template #result-cell="{ row }">
              <span v-if="row.original.winTop || row.original.winBottom" class="tabular-nums">บน {{ row.original.winTop || '-' }} · ล่าง {{ row.original.winBottom || '-' }}</span>
              <UBadge v-else color="neutral" variant="subtle" size="sm">ยังไม่ออกผล</UBadge>
            </template>
            <template #betCount-cell="{ row }">{{ fmt(row.original.betCount) }}</template>
            <template #gross-cell="{ row }">{{ fmt(row.original.gross) }}</template>
            <template #payout-cell="{ row }">{{ fmt(row.original.payout) }}</template>
            <template #netProfit-cell="{ row }">
              <span class="font-semibold" :class="row.original.netProfit >= 0 ? 'text-success' : 'text-error'">{{ fmtSigned(row.original.netProfit) }}</span>
            </template>
            <template #actions-cell="{ row }">
              <div class="flex justify-end gap-1">
                <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-eye" label="ดู" :to="`/history/${row.original.id}`" />
                <UButton v-if="isAdmin" size="xs" color="error" variant="outline" icon="i-lucide-trash-2" aria-label="ลบ" @click="remove(row.original)" />
              </div>
            </template>
          </UTable>
        </UCard>
      </div>
    </template>
  </UDashboardPanel>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { FetchError } from 'ofetch'
import { fmt, fmtSigned } from '~/lib/draw-view'

useHead({ title: 'ประวัติงวด · โปรแกรมคำนวณเจ้ามือหวยลาว' })

interface HistoryItem {
  id: number
  drawName: string
  gross: number
  netHeld: number
  payout: number
  netProfit: number
  winTop: string
  winBottom: string
  betCount: number
  closedAt: number
  closedBy: string
}

const { isAdmin } = useRole()
const confirm = useConfirmDialog()
const toast = useToast()
const { data: items, pending, refresh } = useFetch<HistoryItem[]>('/api/history')

const right = { class: { th: 'text-right', td: 'text-right tabular-nums' } }
const columns: TableColumn<HistoryItem>[] = [
  { accessorKey: 'drawName', header: 'งวด' },
  { id: 'result', header: 'ผล' },
  { accessorKey: 'betCount', header: 'โพย', meta: right },
  { accessorKey: 'gross', header: 'ยอดรับรวม', meta: right },
  { accessorKey: 'payout', header: 'จ่ายรางวัล', meta: right },
  { accessorKey: 'netProfit', header: 'กำไร / ขาดทุน', meta: right },
  { id: 'actions', header: '', meta: { class: { td: 'text-right' } } }
]

const formatDate = (ms: number) => new Date(ms).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })

const cards = computed(() => {
  const list = items.value ?? []
  const total = list.reduce((sum, i) => sum + i.netProfit, 0)
  const best = list.reduce<HistoryItem | undefined>((a, i) => (!a || i.netProfit > a.netProfit ? i : a), undefined)
  const worst = list.reduce<HistoryItem | undefined>((a, i) => (!a || i.netProfit < a.netProfit ? i : a), undefined)
  const tone = (n: number) => (n >= 0 ? 'text-success' : 'text-error')
  return [
    { label: 'จำนวนงวด', value: fmt(list.length), sub: `ยอดรับรวม ${fmt(list.reduce((s, i) => s + i.gross, 0))} ฿`, tone: 'text-highlighted' },
    { label: 'กำไรสุทธิรวม', value: fmtSigned(total), sub: `จ่ายรางวัลรวม ${fmt(list.reduce((s, i) => s + i.payout, 0))} ฿`, tone: tone(total) },
    { label: 'งวดที่ดีที่สุด', value: best ? fmtSigned(best.netProfit) : '-', sub: best?.drawName ?? '-', tone: tone(best?.netProfit ?? 0) },
    { label: 'งวดที่แย่ที่สุด', value: worst ? fmtSigned(worst.netProfit) : '-', sub: worst?.drawName ?? '-', tone: tone(worst?.netProfit ?? 0) }
  ]
})

const remove = async (item: HistoryItem) => {
  if (!await confirm({ title: 'ลบประวัติงวด?', description: `ลบงวด "${item.drawName}" ถาวร กู้คืนไม่ได้`, confirmLabel: 'ลบ', danger: true })) return
  try {
    await $fetch(`/api/history/${item.id}`, { method: 'DELETE' })
    toast.add({ title: `ลบงวด ${item.drawName} แล้ว`, color: 'success' })
    await refresh()
  } catch (e) {
    toast.add({ title: e instanceof FetchError && typeof e.data?.message === 'string' ? e.data.message : 'ลบไม่สำเร็จ', color: 'error' })
  }
}
</script>
