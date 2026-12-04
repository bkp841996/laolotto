<template>
  <UDashboardPanel id="lao-settings">
    <template #header>
      <AppNavbar title="ตั้งค่างวด" lottery="lao" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-6xl space-y-4 sm:space-y-6">
        <DrawErrorAlert lottery="lao" />
        <DrawSettings />
      </div>
    </template>
  </UDashboardPanel>
</template>

<script setup lang="ts">
useHead({ title: 'หวยลาว · ตั้งค่างวด' })
</script>
