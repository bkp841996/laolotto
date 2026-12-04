<template>
  <section class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
    <UCard v-for="card in cards" :key="card.label" :class="['border-t-3', card.accent]" :ui="{ body: 'p-3 sm:p-5' }">
      <p class="text-xs font-semibold text-muted sm:text-sm">{{ card.label }}</p>
      <p class="my-1 text-xl font-bold leading-tight tabular-nums sm:text-2xl lg:text-3xl" :class="card.tone">{{ card.value }}</p>
      <p class="text-xs leading-snug text-muted">{{ card.sub }}</p>
    </UCard>
  </section>
</template>

<script setup lang="ts">
import { THAI_TYPE_LABELS, THAI_TYPES } from '#shared/lotto/thai/state'
import { fmt, fmtSigned } from '~/lib/draw-view'

const { book } = useThaiDraw()

const cards = computed(() => {
  const t = book.value.totals
  const byType = THAI_TYPES.filter(type => t.grossByType[type] > 0).map(type => `${THAI_TYPE_LABELS[type]} ${fmt(t.grossByType[type])}`).join(' | ')
  const tone = (n: number) => (n >= 0 ? 'text-success' : 'text-error')
  return [
    { label: 'ยอดรับรวม', value: `${fmt(t.grossTotal)} ฿`, sub: byType || 'ยังไม่มีโพย', accent: 'border-t-info', tone: 'text-highlighted' },
    { label: 'ยอดรับสุทธิในมือ', value: `${fmt(t.netHeldIncome)} ฿`, sub: `หักส่วนลด ${fmt(t.discountAmount)} ฿ | ตัดส่งสุทธิ ${fmt(t.netLayoffCost)} ฿`, accent: 'border-t-primary', tone: 'text-highlighted' },
    { label: 'กรณีดีที่สุด', value: fmtSigned(t.bestCasePnl), sub: `จ่ายน้อยสุด ${fmt(t.bestPayout)} ฿`, accent: 'border-t-success', tone: tone(t.bestCasePnl) },
    {
      label: 'กรณีเลวร้ายที่สุด', value: fmtSigned(t.worstCasePnl), accent: 'border-t-error', tone: tone(t.worstCasePnl),
      sub: t.worstTop.payout > 0 ? `3 ตัวบนหนักสุด ${t.worstTop.number} (${fmt(t.worstTop.payout)} ฿) รวมล่าง/หน้า/ท้าย` : 'รวมทุกประเภทออกพร้อมกัน'
    }
  ]
})
</script>
