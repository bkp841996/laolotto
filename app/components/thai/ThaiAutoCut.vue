<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-highlighted sm:text-lg">ระบบคัดตัวเกินเพดานออก (ส่งเจ้าใหญ่)</h2>
          <p class="mt-0.5 text-xs text-muted sm:text-sm">เพดานคิดแยกรายประเภท (โต๊ดคิดรวมทั้งกลุ่มเลขสลับ) — ตั้งเพดานได้ที่หน้าตั้งค่างวด</p>
        </div>
        <UBadge v-if="plan.items.length" color="error" variant="subtle">เกินเพดาน {{ plan.items.length }} รายการ</UBadge>
      </div>
    </template>

    <div class="space-y-4">
      <div class="flex flex-wrap gap-1.5">
        <UBadge v-for="type in THAI_TYPES" :key="type" color="neutral" variant="outline">
          {{ THAI_TYPE_LABELS[type] }}: {{ fmt(book.thresholds[type]) }} ฿{{ draw.settings.budgets[type] ? '' : ' (ตามยอดในมือ)' }}
        </UBadge>
      </div>

      <UAlert :color="summary.color" variant="subtle" :title="summary.title" :description="summary.description" />

      <div v-if="plan.items.length" class="space-y-3">
        <UTable :data="plan.items" :columns="columns" sticky class="max-h-[260px]">
          <template #type-cell="{ row }">{{ THAI_TYPE_LABELS[row.original.type] }}</template>
          <template #number-cell="{ row }"><UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge></template>
          <template #held-cell="{ row }">{{ fmt(row.original.held) }}</template>
          <template #payout-cell="{ row }">{{ fmt(row.original.payout) }}</template>
          <template #cut-cell="{ row }"><span class="text-error">{{ fmt(row.original.cut) }}</span></template>
        </UTable>
        <UButton color="warning" icon="i-lucide-scissors" :label="`คัดออกทั้งหมด (${fmt(plan.total)} ฿)`" block @click="cutAll" />
      </div>

      <div v-if="slip.count" class="space-y-2 rounded-lg border border-default p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong class="text-sm">โพยที่คัดออกแล้ว (พร้อมก๊อปปี้ส่งเจ้าใหญ่)</strong>
            <p class="text-xs text-muted">{{ slip.count }} รายการ | รวม {{ fmt(slip.total) }} ฿</p>
          </div>
          <div class="flex gap-2">
            <UButton size="xs" icon="i-lucide-copy" label="คัดลอกโพยคัดออก" @click="copySlip" />
            <UButton size="xs" color="error" variant="outline" label="ล้างรายการคัดออก" @click="clearLayoffs" />
          </div>
        </div>
        <UTextarea :model-value="slip.text" :rows="4" readonly class="w-full" :ui="{ base: 'font-mono' }" />
      </div>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { ThaiCutItem } from '#shared/lotto/thai/engine'
import { THAI_TYPE_LABELS, THAI_TYPES } from '#shared/lotto/thai/state'
import { fmt, fmtSigned, uid } from '~/lib/draw-view'

const { draw, book, plan, slip, save } = useThaiDraw()
const confirm = useConfirmDialog()
const toast = useToast()

const summary = computed(() => {
  const p = plan.value
  if (p.items.length) {
    return {
      color: 'warning' as const,
      title: `พบ ${p.items.length} รายการที่ยอดจ่ายเกินเพดาน`,
      description: `แนะนำคัดออกรวม ${fmt(p.total)} ฿ → หลังคัดออก Worst Case จะเป็น ${fmtSigned(p.projected.totals.worstCasePnl)}`
    }
  }
  if (!draw.value.bets.length) return { color: 'neutral' as const, title: 'ยังไม่มีโพยในงวดนี้', description: 'เมื่อมีตัวเลขเกินเพดาน ระบบจะแสดงรายการที่ต้องคัดออกให้ที่นี่' }
  return { color: 'success' as const, title: 'ยอดในมือปลอดภัยทุกประเภทแล้ว', description: 'ทุกเลขจ่ายไม่เกินเพดานที่ตั้งไว้' }
})

const cutAll = async () => {
  const items = plan.value.items
  if (!items.length) return
  if (!await confirm({ title: 'คัดตัวเกินเพดานออก?', description: `คัดออกทั้งหมด ${items.length} รายการ (รวม ${fmt(plan.value.total)} บาท)` })) return
  for (const layoff of plan.value.layoffs) draw.value.layoffs.push({ id: uid(), ...layoff, isAutoCut: true })
  save()
}

const copySlip = async () => {
  try {
    await navigator.clipboard.writeText(slip.value.text)
    toast.add({ title: 'คัดลอกโพยคัดออกแล้ว', color: 'success', icon: 'i-lucide-check' })
  } catch {
    toast.add({ title: 'คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกเอง', color: 'error' })
  }
}

const clearLayoffs = async () => {
  if (!draw.value.layoffs.length) return
  if (!await confirm({ title: 'ล้างรายการคัดออก?', description: 'ต้องการล้างรายการตัดส่งหวยไทยทั้งหมดหรือไม่?', danger: true, confirmLabel: 'ล้างทั้งหมด' })) return
  draw.value.layoffs = []
  save()
}

const right = { class: { th: 'text-right', td: 'text-right tabular-nums' } }
const columns: TableColumn<ThaiCutItem>[] = [
  { accessorKey: 'type', header: 'ประเภท' },
  { accessorKey: 'number', header: 'เลข' },
  { accessorKey: 'held', header: 'ถืออยู่', meta: right },
  { accessorKey: 'payout', header: 'จ่ายถ้าออก', meta: right },
  { accessorKey: 'cut', header: 'ต้องคัดออก', meta: right }
]
</script>
