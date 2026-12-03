<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-highlighted sm:text-lg">ระบบคัดตัวเกินเพดานออก (ส่งเจ้าใหญ่)</h2>
          <p class="mt-0.5 text-xs text-muted sm:text-sm">ตั้งเพดานยอดจ่ายสูงสุดที่รับสู้ไหว แล้วคัดส่วนที่เกินออกอัตโนมัติในคลิกเดียว</p>
        </div>
        <UBadge v-if="plan.items.length" color="error" variant="subtle">เกินเพดาน {{ plan.items.length }} ตัว</UBadge>
      </div>
    </template>

    <div class="space-y-4">
      <div class="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_auto]">
        <UFormField label="เพดานจ่ายฝั่งบน" help="0 = เทียบยอดรับสุทธิ">
          <UInputNumber :model-value="draw.settings.maxBudgetTop" :min="0" :step="500" :disabled="!isAdmin" class="w-full" @update:model-value="v => setBudget('maxBudgetTop', v)" />
        </UFormField>
        <UFormField label="เพดานจ่ายฝั่งล่าง" help="0 = เทียบยอดรับสุทธิ">
          <UInputNumber :model-value="draw.settings.maxBudgetBottom" :min="0" :step="500" :disabled="!isAdmin" class="w-full" @update:model-value="v => setBudget('maxBudgetBottom', v)" />
        </UFormField>
        <UButton color="warning" icon="i-lucide-scissors" label="คัดตัวเกินเพดานออกทั้งหมด" class="justify-center sm:col-span-2 xl:col-span-1 xl:mt-6" :disabled="!plan.items.length" @click="cutAll" />
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-xs text-muted">ตั้งเพดานด่วน (บน=ล่าง):</span>
        <UButton size="xs" color="neutral" variant="soft" label="เทียบยอดรับสุทธิ (0)" :disabled="!isAdmin" @click="quickBudget(0)" />
        <UButton v-for="amount in [3000, 5000, 10000, 20000]" :key="amount" size="xs" color="neutral" variant="soft" :label="`${fmt(amount)} ฿`" :disabled="!isAdmin" @click="quickBudget(amount)" />
      </div>

      <UAlert :color="summary.color" variant="subtle" :title="summary.title" :description="summary.description" />

      <UTable v-if="plan.items.length" :data="plan.items" :columns="columns" sticky class="max-h-[240px]">
        <template #number-cell="{ row }"><UBadge color="neutral" variant="soft" class="font-bold">{{ row.original.number }}</UBadge></template>
        <template #held-cell="{ row }">{{ fmt(row.original.beforeHeldTop) }} / {{ fmt(row.original.beforeHeldBottom) }}</template>
        <template #payout-cell="{ row }">{{ fmt(row.original.payoutBeforeTop) }} / {{ fmt(row.original.payoutBeforeBottom) }}</template>
        <template #cut-cell="{ row }">
          <span class="text-error">{{ row.original.addTop > 0 ? `บน ${fmt(row.original.addTop)}` : '-' }} {{ row.original.addBottom > 0 ? `ล่าง ${fmt(row.original.addBottom)}` : '' }}</span>
        </template>
        <template #after-cell="{ row }">{{ fmt(row.original.afterHeldTop) }} / {{ fmt(row.original.afterHeldBottom) }}</template>
      </UTable>

      <div v-if="slip.rows.length" class="space-y-2 rounded-lg border border-default p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong class="text-sm">โพยที่คัดออกแล้ว (พร้อมก๊อปปี้ส่งเจ้าใหญ่)</strong>
            <p class="text-xs text-muted">{{ slip.rows.length }} ตัว | บน {{ fmt(slip.totalTop) }} ฿ | ล่าง {{ fmt(slip.totalBottom) }} ฿ | รวม {{ fmt(slip.totalAll) }} ฿</p>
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
import { fmt, fmtSigned, uid } from '~/lib/draw-view'

const { draw, book, plan, slip, save } = useDraw()
const { isAdmin } = useRole()
const confirm = useConfirmDialog()
const toast = useToast()

const setBudget = (key: 'maxBudgetTop' | 'maxBudgetBottom', value: number | null | undefined) => {
  draw.value.settings[key] = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
  save()
}

const quickBudget = (value: number) => {
  draw.value.settings.maxBudgetTop = value
  draw.value.settings.maxBudgetBottom = value
  save()
}

const cutAll = async () => {
  const items = plan.value.items
  if (!items.length) return
  if (!await confirm({ title: 'คัดตัวเกินเพดานออก?', description: `คัดออกทั้งหมด ${items.length} ตัว (รวมยอดตัดส่ง ${fmt(plan.value.totalAddAll)} บาท)` })) return
  for (const it of items) {
    draw.value.layoffs.push({ id: uid(), number: it.number, topAmount: it.addTop, bottomAmount: it.addBottom, isAutoCut: true })
  }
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
  if (!await confirm({ title: 'ล้างรายการคัดออก?', description: 'ต้องการล้างรายการคัดออก (ตัดส่ง) ทั้งหมดหรือไม่?', danger: true, confirmLabel: 'ล้างทั้งหมด' })) return
  draw.value.layoffs = []
  save()
}

const summary = computed(() => {
  const t = book.value.totals
  const p = plan.value
  if (p.items.length) {
    return {
      color: 'warning' as const,
      title: `พบ ${p.items.length} ตัวเลขที่ยอดจ่ายเกินเพดาน (บน ${fmt(t.thresholdTop)} ฿ / ล่าง ${fmt(t.thresholdBottom)} ฿)`,
      description: `แนะนำคัดออกรวม ${fmt(p.totalAddAll)} ฿ (บน ${fmt(p.totalAddTop)} ฿ | ล่าง ${fmt(p.totalAddBottom)} ฿) → หลังคัดออก Worst Case จะเป็น ${fmtSigned(p.projectedBook.totals.worstCasePnl)}`
    }
  }
  if (!draw.value.bets.length) {
    return { color: 'neutral' as const, title: 'ยังไม่มีโพยในงวดนี้', description: 'เมื่อมีตัวเลขเกินเพดาน ระบบจะแสดงรายการที่ต้องคัดออกให้ที่นี่' }
  }
  return { color: 'success' as const, title: 'ยอดในมือปลอดภัยทุกตัวแล้ว', description: `ทุกตัวจ่ายไม่เกินเพดาน บน ${fmt(t.thresholdTop)} ฿ / ล่าง ${fmt(t.thresholdBottom)} ฿` }
})

type PlanItem = typeof plan.value.items[number]
const right = { class: { th: 'text-right', td: 'text-right tabular-nums' } }
const columns: TableColumn<PlanItem>[] = [
  { accessorKey: 'number', header: 'เลข' },
  { id: 'held', header: 'ถืออยู่ (บน/ล่าง)', meta: right },
  { id: 'payout', header: 'จ่ายถ้าออก (บน/ล่าง)', meta: right },
  { id: 'cut', header: 'ต้องคัดออก', meta: right },
  { id: 'after', header: 'เหลือถือหลังคัด', meta: right }
]
</script>
