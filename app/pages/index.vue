<template>
  <UDashboardPanel id="dashboard">
    <template #header>
      <AppNavbar title="แดชบอร์ด" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-[1440px] space-y-4 sm:space-y-6">
        <DrawErrorAlert />
        <DrawHeader />
        <DrawSummary />

        <div class="grid items-start gap-4 sm:gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <section class="min-w-0 space-y-4 sm:space-y-6">
            <BetEntry />
            <BetLog />
          </section>
          <section class="min-w-0 space-y-4 sm:space-y-6">
            <DrawSettlement />
            <AutoCutPanel />
            <RiskAnalysis />
          </section>
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>
