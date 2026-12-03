<template>
  <USwitch
    :model-value="isDark"
    color="neutral"
    size="lg"
    checked-icon="i-lucide-moon"
    unchecked-icon="i-lucide-sun"
    aria-label="สลับโหมดมืด"
    @update:model-value="value => { colorMode.preference = value ? 'dark' : 'light' }"
  />
</template>

<script setup lang="ts">
const colorMode = useColorMode()
const isDark = computed(() => colorMode.value === 'dark')
</script>
