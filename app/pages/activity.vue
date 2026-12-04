<template>
  <UDashboardPanel id="activity">
    <template #header>
      <AppNavbar title="บันทึกการใช้งาน" />
    </template>
    <template #body>
      <div class="mx-auto w-full max-w-6xl space-y-4">
        <UAlert v-if="!isAdmin" color="neutral" variant="subtle" icon="i-lucide-lock" title="เฉพาะผู้ดูแล (Admin) เท่านั้น" />
        <UCard v-else :ui="{ body: 'p-0 sm:p-0' }">
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base font-semibold text-highlighted sm:text-lg">ใครทำอะไร เมื่อไหร่</h2>
                <p class="mt-0.5 text-xs text-muted sm:text-sm">บันทึกการเข้าสู่ระบบ จัดการผู้ใช้ เพิ่ม/ลบโพย ตัดส่ง ผลรางวัล ตั้งค่า และการเริ่มงวดใหม่</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <UTabs v-model="lotteryFilter" :items="lotteryFilters" :content="false" size="sm" />
                <UInput v-model="filter" icon="i-lucide-search" placeholder="ค้นหาผู้ใช้ / เลข / รายละเอียด" size="sm" class="w-64" />
              </div>
            </div>
          </template>
          <UTable :data="filtered" :columns="columns" :loading="loading" empty="ยังไม่มีบันทึก">
            <template #at-cell="{ row }"><span class="whitespace-nowrap text-muted">{{ formatDate(row.original.at) }}</span></template>
            <template #lottery-cell="{ row }">
              <UBadge v-if="isLottery(row.original.lottery)" :data-lottery="row.original.lottery" color="primary" variant="subtle" class="whitespace-nowrap">
                {{ LOTTERY_FLAGS[row.original.lottery] }} {{ LOTTERY_LABELS[row.original.lottery] }}
              </UBadge>
              <span v-else class="text-muted">บัญชี</span>
            </template>
            <template #username-cell="{ row }"><span class="font-medium text-highlighted">{{ row.original.username }}</span></template>
            <template #action-cell="{ row }">
              <UBadge :color="labelOf(row.original.action).color" variant="subtle" class="whitespace-nowrap">{{ labelOf(row.original.action).label }}</UBadge>
            </template>
            <template #detail-cell="{ row }"><span class="whitespace-normal break-words">{{ row.original.detail }}</span></template>
          </UTable>
          <div v-if="hasMore" class="flex justify-center border-t border-default p-3">
            <UButton color="neutral" variant="outline" label="โหลดเพิ่ม" :loading="loading" @click="load()" />
          </div>
        </UCard>
      </div>
    </template>
  </UDashboardPanel>
</template>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { isLottery, LOTTERY_FLAGS, LOTTERY_LABELS } from '#shared/lotto/lottery'

useHead({ title: 'บันทึกการใช้งาน · เจ้ามือหวย' })

interface LogRow {
  id: number
  lottery: string | null
  at: number
  username: string
  action: string
  detail: string
}

type Color = 'primary' | 'success' | 'warning' | 'error' | 'info' | 'neutral'
const LABELS: Record<string, { label: string, color: Color }> = {
  'bet.add': { label: 'เพิ่มโพย', color: 'success' },
  'bet.remove': { label: 'ลบโพย', color: 'error' },
  'layoff.add': { label: 'ตัดส่ง', color: 'info' },
  'layoff.remove': { label: 'ลบตัดส่ง', color: 'warning' },
  'result': { label: 'ผลรางวัล', color: 'primary' },
  'settings': { label: 'ตั้งค่างวด', color: 'neutral' },
  'draw.rename': { label: 'ชื่องวด', color: 'neutral' },
  'draw.close': { label: 'ปิดรับโพย', color: 'warning' },
  'draw.open': { label: 'เปิดรับโพย', color: 'success' },
  'draw.reset': { label: 'เริ่มงวดใหม่', color: 'error' },
  'history.delete': { label: 'ลบประวัติงวด', color: 'error' },
  'auth.login': { label: 'เข้าสู่ระบบ', color: 'neutral' },
  'password.change': { label: 'เปลี่ยนรหัสผ่าน', color: 'info' },
  'user.create': { label: 'เพิ่มผู้ใช้', color: 'success' },
  'user.delete': { label: 'ลบผู้ใช้', color: 'error' },
  'user.reset2fa': { label: 'รีเซ็ต 2FA', color: 'warning' },
  'user.resetPassword': { label: 'รีเซ็ตรหัสผ่าน', color: 'warning' }
}
const labelOf = (action: string) => LABELS[action] ?? { label: action, color: 'neutral' as const }

const PAGE = 100
const { isAdmin } = useRole()
const rows = ref<LogRow[]>([])
const loading = ref(false)
const hasMore = ref(false)
const filter = ref('')

const load = async () => {
  loading.value = true
  try {
    const before = rows.value.at(-1)?.id
    const page = await $fetch<LogRow[]>('/api/activity', { query: { limit: PAGE, ...(before ? { before } : {}) } })
    rows.value.push(...page)
    hasMore.value = page.length === PAGE
  } finally {
    loading.value = false
  }
}
onMounted(() => { if (isAdmin.value) void load() })

const lotteryFilter = ref<'all' | 'lao' | 'thai' | 'account'>('all')
const lotteryFilters = [
  { label: 'ทั้งหมด', value: 'all' },
  { label: `${LOTTERY_FLAGS.lao} ลาว`, value: 'lao' },
  { label: `${LOTTERY_FLAGS.thai} ไทย`, value: 'thai' },
  { label: 'บัญชี', value: 'account' }
]

const filtered = computed(() => {
  const q = filter.value.trim().toLowerCase()
  return rows.value
    .filter(r => lotteryFilter.value === 'all' || (lotteryFilter.value === 'account' ? !r.lottery : r.lottery === lotteryFilter.value))
    .filter(r => !q || `${r.username} ${r.detail} ${labelOf(r.action).label}`.toLowerCase().includes(q))
})

const columns: TableColumn<LogRow>[] = [
  { accessorKey: 'at', header: 'เวลา' },
  { accessorKey: 'lottery', header: 'หวย' },
  { accessorKey: 'username', header: 'ผู้ใช้' },
  { accessorKey: 'action', header: 'การกระทำ' },
  { accessorKey: 'detail', header: 'รายละเอียด' }
]

const formatDate = (ms: number) => new Date(ms).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'medium' })
</script>
