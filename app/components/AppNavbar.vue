<template>
  <UDashboardNavbar :title="title">
    <template #right>
      <UBadge :color="badge.color" variant="subtle" :icon="badge.icon" class="max-w-56 truncate" :title="status.message || undefined">
        {{ badge.label }}
      </UBadge>
      <ColorModeSwitch />
    </template>
  </UDashboardNavbar>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()

const { status } = useDraw()

const badge = computed(() => {
  if (status.value.error) return { color: 'error' as const, icon: 'i-lucide-circle-alert', label: 'เชื่อมต่อมีปัญหา' }
  if (status.value.message) return { color: 'neutral' as const, icon: 'i-lucide-loader', label: status.value.message }
  return { color: 'success' as const, icon: 'i-lucide-circle-check', label: 'บันทึกแล้ว' }
})
</script>
