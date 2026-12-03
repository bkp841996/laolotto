<template>
  <UDashboardPanel id="settings">
    <template #header>
      <AppNavbar title="ตั้งค่าระบบ" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-6xl space-y-8">
        <DrawErrorAlert />

        <section v-if="isAdmin" class="space-y-4">
          <div>
            <h2 class="text-lg font-bold text-highlighted sm:text-xl">บัญชีผู้ใช้</h2>
            <p class="text-sm text-muted">เพิ่ม ลบ และรีเซ็ต 2FA ให้ผู้ใช้</p>
          </div>
          <UserManagement />
        </section>

        <section class="space-y-4">
          <MyAccount />
        </section>
      </div>
    </template>
  </UDashboardPanel>
</template>

<script setup lang="ts">
useHead({ title: 'ตั้งค่าระบบ · โปรแกรมคำนวณเจ้ามือหวยลาว' })

const { user } = useUserSession()
const isAdmin = computed(() => user.value?.role === 'admin')
</script>
