<template>
  <UDashboardPanel id="thai-dashboard" data-lottery="thai">
    <template #header>
      <AppNavbar title="แดชบอร์ด" lottery="thai" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-[1440px] space-y-4 sm:space-y-6">
        <DrawErrorAlert lottery="thai" />
        <ThaiHeader />
        <ThaiSummary />

        <div class="grid items-start gap-4 sm:gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <section class="min-w-0 space-y-4 sm:space-y-6">
            <ThaiBetEntry />
            <ThaiBetLog />
          </section>
          <section class="min-w-0 space-y-4 sm:space-y-6">
            <ThaiSettlement />
            <ThaiAutoCut />
            <ThaiRisk />
          </section>
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>

<script setup lang="ts">
useHead({ title: 'หวยไทย · แดชบอร์ด' })
onMounted(() => localStorage.setItem('lotto:last', 'thai'))
</script>
