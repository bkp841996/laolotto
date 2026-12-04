<template>
  <UDashboardNavbar>
    <template #title>
      <div class="flex min-w-0 items-center gap-2">
        <UBadge v-if="lottery" :data-lottery="lottery" color="primary" variant="subtle" class="shrink-0">
          {{ LOTTERY_FLAGS[lottery] }} {{ LOTTERY_LABELS[lottery] }}
        </UBadge>
        <span class="truncate font-semibold text-highlighted">{{ title }}</span>
      </div>
    </template>
    <template #right>
      <UBadge :color="badge.color" variant="subtle" :icon="badge.icon" class="max-w-56 truncate" :title="message || undefined">
        {{ badge.label }}
      </UBadge>
      <ColorModeSwitch />
    </template>
  </UDashboardNavbar>
</template>

<script setup lang="ts">
import { LOTTERIES, LOTTERY_FLAGS, LOTTERY_LABELS, type Lottery } from '#shared/lotto/lottery'

const props = defineProps<{ title: string, lottery?: Lottery }>()

// A lottery page shows its own draw; shared pages summarise both.
const statuses = computed(() => (props.lottery ? [props.lottery] : [...LOTTERIES]).map(l => useDrawStatus(l).value))
const message = computed(() => statuses.value.map(s => s.message).filter(Boolean).join(' · '))

const badge = computed(() => {
  if (statuses.value.some(s => s.error)) return { color: 'error' as const, icon: 'i-lucide-circle-alert', label: 'เชื่อมต่อมีปัญหา' }
  if (message.value) return { color: 'neutral' as const, icon: 'i-lucide-loader', label: statuses.value.find(s => s.message)?.message ?? '' }
  return { color: 'success' as const, icon: 'i-lucide-circle-check', label: 'บันทึกแล้ว' }
})
</script>
