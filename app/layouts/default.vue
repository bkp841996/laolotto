<template>
  <UDashboardGroup unit="rem" storage="local" storage-key="lotto-dashboard">
    <UDashboardSidebar
      collapsible
      resizable
      :default-size="16"
      :min-size="14"
      :max-size="20"
      :ui="{ footer: 'border-t border-default' }"
    >
      <template #header="{ collapsed }">
        <NuxtLink to="/" class="flex min-w-0 items-center gap-2.5" :class="collapsed && 'mx-auto'">
          <img src="/favicon.svg" alt="" class="size-8 shrink-0 rounded-lg" width="32" height="32">
          <span v-if="!collapsed" class="truncate font-bold text-highlighted">เจ้ามือหวย</span>
        </NuxtLink>
      </template>

      <template #default="{ collapsed }">
        <UNavigationMenu :collapsed="collapsed" :items="items" orientation="vertical" />
      </template>

      <template #footer="{ collapsed }">
        <div class="flex w-full items-center gap-2">
          <UAvatar :text="initial" size="md" class="shrink-0" :ui="{ root: 'bg-primary', fallback: 'font-semibold text-white' }" />
          <div v-if="!collapsed" class="min-w-0 flex-1 leading-tight">
            <p class="truncate text-sm font-semibold text-highlighted">{{ user?.username }}</p>
            <p class="text-xs text-muted">{{ user?.role === 'admin' ? 'Admin' : 'User' }}</p>
          </div>
          <UButton v-if="!collapsed" icon="i-lucide-log-out" color="neutral" variant="ghost" aria-label="ออกจากระบบ" @click="logout" />
        </div>
      </template>
    </UDashboardSidebar>

    <slot />
  </UDashboardGroup>
</template>

<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const { user, clear } = useUserSession()
const confirm = useConfirmDialog()

const { isAdmin } = useRole()
const items = computed<NavigationMenuItem[]>(() => [
  { label: '🇱🇦 หวยลาว', type: 'label' },
  { label: 'แดชบอร์ด', icon: 'i-lucide-layout-dashboard', to: '/lao' },
  { label: 'ตั้งค่างวด', icon: 'i-lucide-sliders-horizontal', to: '/lao/settings' },
  { label: '🇹🇭 หวยไทย', type: 'label' },
  { label: 'แดชบอร์ด', icon: 'i-lucide-layout-dashboard', to: '/thai', class: 'thai-nav' },
  { label: 'ตั้งค่างวด', icon: 'i-lucide-sliders-horizontal', to: '/thai/settings', class: 'thai-nav' },
  { label: 'รวม', type: 'label' },
  { label: 'ประวัติงวด', icon: 'i-lucide-history', to: '/history' },
  { label: 'ระบบ', type: 'label' },
  ...(isAdmin.value ? [{ label: 'บันทึกการใช้งาน', icon: 'i-lucide-scroll-text', to: '/activity' }] : []),
  { label: 'ตั้งค่าระบบ', icon: 'i-lucide-settings', to: '/settings' }
])

const initial = computed(() => (user.value?.username ?? '?').slice(0, 1).toUpperCase())

const logout = async () => {
  const ok = await confirm({
    title: 'ออกจากระบบ',
    description: 'คุณต้องการออกจากระบบใช่หรือไม่?',
    confirmLabel: 'ตกลง',
    danger: true
  })
  if (!ok) return
  await clear()
  await navigateTo('/login')
}

// Load/save the draw once for every dashboard page.
let stop: (() => void) | undefined
onMounted(() => { stop = startDrawSync() })
onBeforeUnmount(() => stop?.())
</script>
