<template>
  <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-copy" label="คัดลอกสรุป" @click="copy" />
</template>

<script setup lang="ts">
import type { Draw } from '#shared/lotto/state'
import type { ThaiDraw } from '#shared/lotto/thai/state'
import { thaiCustomerSlip } from '#shared/lotto/thai/engine'
import { customerSlip } from '~/lib/draw-view'

const props = defineProps<{ customer: string } & ({ lottery?: 'lao', draw: Draw } | { lottery: 'thai', draw: ThaiDraw })>()
const toast = useToast()

const copy = async () => {
  const text = props.lottery === 'thai' ? thaiCustomerSlip(props.draw, props.customer) : customerSlip(props.draw, props.customer)
  try {
    await navigator.clipboard.writeText(text)
    toast.add({ title: `คัดลอกสรุปยอด ${props.customer} แล้ว`, description: 'วางในแชท LINE ได้เลย', color: 'success', icon: 'i-lucide-check' })
  } catch {
    toast.add({ title: 'คัดลอกไม่สำเร็จ', color: 'error' })
  }
}
</script>
