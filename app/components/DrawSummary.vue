<template>
  <section class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
    <UCard v-for="card in cards" :key="card.label" :class="['border-t-3', card.accent]" :ui="{ body: 'p-3 sm:p-5' }">
      <p class="text-xs font-semibold text-muted sm:text-sm">{{ card.label }}</p>
      <p
        class="my-1 text-xl font-bold leading-tight tabular-nums sm:text-2xl lg:text-3xl"
        :class="card.tone === undefined ? 'text-highlighted' : card.tone ? 'text-success' : 'text-error'"
      >
        {{ card.value }}
      </p>
      <p class="text-xs leading-snug text-muted">{{ card.sub }}</p>
    </UCard>
  </section>
</template>

<script setup lang="ts">
import { fmt, fmtSigned } from '~/lib/draw-view'

const { book } = useDraw()

const cards = computed(() => {
  const t = book.value.totals
  return [
    { label: 'ยอดรับรวม (Gross)', value: `${fmt(t.grossTotal)} ฿`, sub: `บน ${fmt(t.grossTop)} ฿ | ล่าง ${fmt(t.grossBottom)} ฿`, accent: 'border-t-info' },
    { label: 'ยอดรับสุทธิในมือ (Net Held)', value: `${fmt(t.netHeldIncome)} ฿`, sub: `หักส่วนลด ${fmt(t.discountAmount)} ฿ | ตัดส่งสุทธิ ${fmt(t.netLayoffCost)} ฿`, accent: 'border-t-primary' },
    {
      label: 'กรณีดีที่สุด (Best Case)', value: fmtSigned(t.bestCasePnl), tone: t.bestCasePnl >= 0,
      sub: `บน ${t.bestTop.number} (${fmt(t.bestTop.payout)} ฿) | ล่าง ${t.bestBottom.number} (${fmt(t.bestBottom.payout)} ฿)`, accent: 'border-t-success'
    },
    {
      label: 'กรณีเลวร้ายที่สุด (Worst Case)', value: fmtSigned(t.worstCasePnl), tone: t.worstCasePnl >= 0,
      sub: `บนสูงสุด ${t.worstTop.number} (${fmt(t.worstTop.payout)} ฿) | ล่างสูงสุด ${t.worstBottom.number} (${fmt(t.worstBottom.payout)} ฿)`, accent: 'border-t-error'
    }
  ]
})
</script>
