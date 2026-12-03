<template>
  <UModal :title="title" :description="description" :ui="{ footer: 'justify-end' }" @update:open="open => !open && emit('close', false)">
    <template #footer>
      <UButton label="ยกเลิก" color="neutral" variant="outline" @click="emit('close', false)" />
      <UButton :label="confirmLabel" :color="danger ? 'error' : 'primary'" @click="emit('close', true)" />
    </template>
  </UModal>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  description?: string
  confirmLabel?: string
  danger?: boolean
}>(), { description: undefined, confirmLabel: 'ยืนยัน', danger: false })

const emit = defineEmits<{ close: [value: boolean] }>()
</script>
