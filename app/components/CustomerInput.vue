<template>
  <UInput v-model="model" placeholder="เช่น ลูกค้าทั่วไป, พี่เอ" class="w-full" :ui="{ trailing: 'pe-1' }">
    <template v-if="names.length" #trailing>
      <UDropdownMenu :items="names" :content="{ align: 'end' }">
        <UButton icon="i-lucide-chevron-down" color="neutral" variant="link" size="sm" aria-label="เลือกลูกค้าเดิม" />
      </UDropdownMenu>
    </template>
  </UInput>
</template>

<script setup lang="ts">
import { customerNames } from '~/lib/draw-view'

const model = defineModel<string>({ required: true })
const { draw } = useDraw()
const names = computed(() => customerNames(draw.value.bets).map(name => ({ label: name, onSelect: () => { model.value = name } })))
</script>
