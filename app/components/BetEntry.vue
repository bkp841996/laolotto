<template>
  <UCard>
    <template #header>
      <h2 class="text-base font-semibold text-highlighted sm:text-lg">จัดการโพย</h2>
    </template>
    <UTabs :items="items" class="w-full" :ui="{ content: 'pt-4', leadingIcon: 'hidden sm:inline-flex' }">
      <template #single><SingleBetEntry /></template>
      <template #bulk><BulkBetEntry /></template>
      <template #layoff><LayoffEntry /></template>
    </UTabs>
  </UCard>
</template>

<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'

const items: TabsItem[] = [
  { label: 'ทีละตัว', icon: 'i-lucide-pencil', slot: 'single' },
  { label: 'โพยด่วน', icon: 'i-lucide-clipboard-list', slot: 'bulk' },
  { label: 'ตัดส่งออก', icon: 'i-lucide-send', slot: 'layoff' }
]
</script>
