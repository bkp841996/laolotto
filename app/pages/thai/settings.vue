<template>
  <UDashboardPanel id="thai-settings" data-lottery="thai">
    <template #header>
      <AppNavbar title="ตั้งค่างวด" lottery="thai" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-6xl space-y-4 sm:space-y-6">
        <DrawErrorAlert lottery="thai" />
        <ThaiSettings />
      </div>
    </template>
  </UDashboardPanel>
</template>

<script setup lang="ts">
useHead({ title: 'หวยไทย · ตั้งค่างวด' })
</script>
