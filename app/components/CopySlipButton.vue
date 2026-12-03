<template>
  <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-copy" label="คัดลอกสรุป" @click="copy" />
</template>

<script setup lang="ts">
import type { Draw } from '#shared/lotto/state'
import { customerSlip } from '~/lib/draw-view'

const props = defineProps<{ draw: Draw, customer: string }>()
const toast = useToast()

const copy = async () => {
  try {
    await navigator.clipboard.writeText(customerSlip(props.draw, props.customer))
    toast.add({ title: `คัดลอกสรุปยอด ${props.customer} แล้ว`, description: 'วางในแชท LINE ได้เลย', color: 'success', icon: 'i-lucide-check' })
  } catch {
    toast.add({ title: 'คัดลอกไม่สำเร็จ', color: 'error' })
  }
}
</script>
