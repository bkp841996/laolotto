<template>
  <UDashboardPanel id="draw-settings">
    <template #header>
      <AppNavbar title="ตั้งค่างวด" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-6xl space-y-4 sm:space-y-6">
        <DrawErrorAlert />
        <DrawSettings />
      </div>
    </template>
  </UDashboardPanel>
</template>

<script setup lang="ts">
useHead({ title: 'ตั้งค่างวด · โปรแกรมคำนวณเจ้ามือหวยลาว' })
</script>
