<template>
  <div />
</template>

<script setup lang="ts">
// Open the lottery used last on this device (Lao by default).
onMounted(() => {
  void navigateTo(localStorage.getItem('lotto:last') === 'thai' ? '/thai' : '/lao', { replace: true })
})
</script>
