<template>
  <div class="space-y-4 sm:space-y-6">
    <UCard :ui="{ body: 'p-0 sm:p-0' }">
      <template #header>
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">ผู้ใช้งาน</h2>
        <p class="mt-0.5 text-xs text-muted sm:text-sm">ผู้ดูแล (Admin) จัดการบัญชีได้ — ผู้ใช้ (User) ใช้แดชบอร์ดและตั้งค่างวดได้</p>
      </template>
      <UTable :data="users ?? []" :columns="columns" :loading="pending" empty="ยังไม่มีผู้ใช้ใน D1">
        <template #username-cell="{ row }">
          <div class="flex items-center gap-2">
            <span class="font-medium text-highlighted">{{ row.original.username }}</span>
            <UBadge v-if="row.original.id === me?.id" size="sm" color="neutral" variant="outline">คุณ</UBadge>
          </div>
        </template>
        <template #role-cell="{ row }">
          <UBadge :color="row.original.role === 'admin' ? 'primary' : 'neutral'" variant="subtle">
            {{ row.original.role === 'admin' ? 'Admin' : 'User' }}
          </UBadge>
        </template>
        <template #totp-cell="{ row }">
          <UBadge :color="row.original.totpEnabled ? 'success' : 'warning'" variant="subtle" :icon="row.original.totpEnabled ? 'i-lucide-shield-check' : 'i-lucide-shield-alert'">
            {{ row.original.totpEnabled ? 'เปิดใช้งานแล้ว' : 'รอตั้งค่าครั้งแรก' }}
          </UBadge>
        </template>
        <template #actions-cell="{ row }">
          <div class="flex justify-end gap-1">
            <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-rotate-ccw" label="รีเซ็ต 2FA" :disabled="!row.original.totpEnabled" @click="reset2fa(row.original)" />
            <UButton size="xs" color="error" variant="outline" icon="i-lucide-trash-2" label="ลบ" :disabled="row.original.id === me?.id" @click="remove(row.original)" />
          </div>
        </template>
      </UTable>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">เพิ่มบัญชีผู้ใช้งาน</h2>
        <p class="mt-0.5 text-xs text-muted sm:text-sm">ผู้ใช้ใหม่จะต้องตั้งค่า 2FA ตอนเข้าสู่ระบบครั้งแรก</p>
      </template>
      <UForm :schema="schema" :state="form" class="space-y-4" @submit="add">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="ชื่อผู้ใช้" name="username">
            <UInput v-model="form.username" icon="i-lucide-user" placeholder="เช่น somchai" autocomplete="off" class="w-full" />
          </UFormField>
          <UFormField label="บทบาท" name="role">
            <USelect v-model="form.role" :items="roles" class="w-full" />
          </UFormField>
        </div>
        <UFormField label="รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)" name="password">
          <div class="flex gap-2">
            <UInput v-model="form.password" :type="showPassword ? 'text' : 'password'" icon="i-lucide-lock" autocomplete="new-password" class="flex-1" :ui="{ trailing: 'pe-1' }">
              <template #trailing>
                <UButton :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'" color="neutral" variant="link" size="sm" :aria-label="showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'" @click="showPassword = !showPassword" />
              </template>
            </UInput>
            <UButton color="neutral" variant="outline" icon="i-lucide-sparkles" label="สุ่มรหัสผ่าน" @click="randomPassword" />
          </div>
        </UFormField>
        <UButton type="submit" icon="i-lucide-user-plus" label="เพิ่มผู้ใช้งาน" :loading="saving" />
      </UForm>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent, TableColumn } from '@nuxt/ui'
import { FetchError } from 'ofetch'

interface UserItem {
  id: number
  username: string
  role: 'admin' | 'user'
  totpEnabled: boolean
  createdAt: number
}

const { user: me } = useUserSession()
const toast = useToast()
const confirm = useConfirmDialog()
const { data: users, pending, refresh } = useFetch<UserItem[]>('/api/users')

const columns: TableColumn<UserItem>[] = [
  { accessorKey: 'username', header: 'ชื่อผู้ใช้' },
  { accessorKey: 'role', header: 'บทบาท' },
  { id: 'totp', header: '2FA' },
  { id: 'actions', header: '', meta: { class: { td: 'text-right' } } }
]

const roles = [
  { value: 'user', label: 'User — ใช้งานแดชบอร์ด' },
  { value: 'admin', label: 'Admin — จัดการได้ทุกอย่าง' }
]

const schema = z.object({
  username: z.string().trim().regex(/^[\w.-]{1,64}$/, 'ใช้ได้เฉพาะ a-z 0-9 . _ - (ไม่เกิน 64 ตัว)'),
  password: z.string().min(8, 'อย่างน้อย 8 ตัวอักษร').max(256),
  role: z.enum(['admin', 'user'])
})
type Schema = z.output<typeof schema>

const form = reactive<Schema>({ username: '', password: '', role: 'user' })
const showPassword = ref(false)
const saving = ref(false)

const errorMessage = (e: unknown) => e instanceof FetchError && typeof e.data?.message === 'string' ? e.data.message : 'ทำรายการไม่สำเร็จ'

const randomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  form.password = Array.from(crypto.getRandomValues(new Uint32Array(14)), n => chars[n % chars.length]).join('')
  showPassword.value = true
}

const add = async ({ data }: FormSubmitEvent<Schema>) => {
  saving.value = true
  try {
    await $fetch('/api/users', { method: 'POST', body: data })
    toast.add({ title: `เพิ่ม ${data.username} แล้ว`, description: 'แจ้งรหัสผ่านให้ผู้ใช้ แล้วให้ตั้ง 2FA ตอนเข้าสู่ระบบครั้งแรก', color: 'success', icon: 'i-lucide-check' })
    Object.assign(form, { username: '', password: '', role: 'user' })
    showPassword.value = false
    await refresh()
  } catch (e) {
    toast.add({ title: errorMessage(e), color: 'error' })
  } finally {
    saving.value = false
  }
}

const reset2fa = async (target: UserItem) => {
  if (!await confirm({ title: 'รีเซ็ต 2FA?', description: `${target.username} จะต้องสแกน QR ตั้งค่าใหม่ตอนเข้าสู่ระบบครั้งถัดไป`, confirmLabel: 'รีเซ็ต' })) return
  try {
    await $fetch(`/api/users/${target.id}/reset-2fa`, { method: 'POST' })
    toast.add({ title: `รีเซ็ต 2FA ของ ${target.username} แล้ว`, color: 'success' })
    await refresh()
  } catch (e) {
    toast.add({ title: errorMessage(e), color: 'error' })
  }
}

const remove = async (target: UserItem) => {
  if (!await confirm({ title: 'ลบผู้ใช้?', description: `ลบบัญชี ${target.username} ถาวร`, confirmLabel: 'ลบ', danger: true })) return
  try {
    await $fetch(`/api/users/${target.id}`, { method: 'DELETE' })
    toast.add({ title: `ลบ ${target.username} แล้ว`, color: 'success' })
    await refresh()
  } catch (e) {
    toast.add({ title: errorMessage(e), color: 'error' })
  }
}
</script>
