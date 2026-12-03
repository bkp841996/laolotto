<template>
  <UCard>
    <template #header>
      <h2 class="text-base font-semibold text-highlighted sm:text-lg">บัญชีของฉัน</h2>
      <p class="mt-0.5 text-xs text-muted sm:text-sm">{{ user?.username }} · {{ user?.role === 'admin' ? 'Admin' : 'User' }}</p>
    </template>

    <UAlert
      v-if="isEnvAdmin"
      color="neutral"
      variant="subtle"
      icon="i-lucide-info"
      title="บัญชีผู้ดูแลจาก .env"
      description="เปลี่ยนรหัสได้ที่ NUXT_ADMIN_PASSWORD ใน .env / Cloudflare และบัญชีนี้ไม่ใช้ 2FA"
    />

    <div v-else class="space-y-6">
      <UForm :schema="schema" :state="form" class="space-y-4" @submit="changePassword">
        <UFormField label="รหัสผ่านปัจจุบัน" name="currentPassword">
          <UInput v-model="form.currentPassword" type="password" icon="i-lucide-lock" autocomplete="current-password" class="w-full" />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="รหัสผ่านใหม่" name="newPassword">
            <UInput v-model="form.newPassword" type="password" icon="i-lucide-lock" autocomplete="new-password" class="w-full" />
          </UFormField>
          <UFormField label="ยืนยันรหัสผ่านใหม่" name="confirmPassword">
            <UInput v-model="form.confirmPassword" type="password" icon="i-lucide-lock" autocomplete="new-password" class="w-full" />
          </UFormField>
        </div>
        <UButton type="submit" label="เปลี่ยนรหัสผ่าน" :loading="saving" />
      </UForm>

      <USeparator />

      <div class="space-y-2">
        <h3 class="font-semibold text-highlighted">ยืนยันตัวตนสองชั้น (2FA)</h3>
        <p class="text-sm text-muted">ใช้รหัส 6 หลักจากแอป Authenticator ทุกครั้งที่เข้าสู่ระบบ</p>
        <div class="flex flex-wrap items-center gap-2">
          <UBadge color="success" variant="subtle" icon="i-lucide-shield-check">เปิดใช้งานแล้ว</UBadge>
          <span class="text-xs text-muted">2FA บังคับทุกบัญชี — ปิดเองไม่ได้ ถ้าเปลี่ยนมือถือให้ผู้ดูแลกด "รีเซ็ต 2FA"</span>
        </div>
      </div>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { FetchError } from 'ofetch'

const { user } = useUserSession()
const toast = useToast()
const isEnvAdmin = computed(() => user.value?.id === 0)

const schema = z.object({
  currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านปัจจุบัน'),
  newPassword: z.string().min(8, 'อย่างน้อย 8 ตัวอักษร').max(256),
  confirmPassword: z.string()
}).refine(d => d.newPassword === d.confirmPassword, { path: ['confirmPassword'], message: 'รหัสผ่านไม่ตรงกัน' })
type Schema = z.output<typeof schema>

const form = reactive<Schema>({ currentPassword: '', newPassword: '', confirmPassword: '' })
const saving = ref(false)

const changePassword = async ({ data }: FormSubmitEvent<Schema>) => {
  saving.value = true
  try {
    await $fetch('/api/me/password', { method: 'POST', body: { currentPassword: data.currentPassword, newPassword: data.newPassword } })
    toast.add({ title: 'เปลี่ยนรหัสผ่านแล้ว', color: 'success', icon: 'i-lucide-check' })
    Object.assign(form, { currentPassword: '', newPassword: '', confirmPassword: '' })
  } catch (e) {
    toast.add({ title: e instanceof FetchError && typeof e.data?.message === 'string' ? e.data.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ', color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>
