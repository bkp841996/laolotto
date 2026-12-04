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
const model = defineModel<string>({ required: true })
const { draw } = useThaiDraw()
const names = computed(() => [...new Set(draw.value.bets.map(b => b.customer.trim()).filter(Boolean))]
  .map(name => ({ label: name, onSelect: () => { model.value = name } })))
</script>
