<template>
  <UAlert v-if="status.error" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="status.message" role="alert" />
</template>

<script setup lang="ts">
const { status } = useDraw()
</script>
