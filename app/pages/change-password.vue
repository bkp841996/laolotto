<template>
  <div class="relative grid min-h-screen place-items-center bg-default p-6">
    <ColorModeSwitch class="absolute right-4 top-4" />

    <UCard class="w-full max-w-sm shadow-lg" :ui="{ header: 'py-5 sm:py-6', body: 'sm:p-6' }">
      <template #header>
        <div class="text-center">
          <img src="/favicon.svg" alt="" class="mx-auto mb-3 size-16 rounded-2xl shadow-md" width="64" height="64">
          <h1 class="text-2xl font-bold text-highlighted">ตั้งรหัสผ่านใหม่</h1>
          <p class="mt-1 text-sm text-muted">รหัสนี้ผู้ดูแลตั้งให้ชั่วคราว กรุณาตั้งรหัสของคุณเองก่อนใช้งาน</p>
        </div>
      </template>

      <UForm :schema="schema" :state="form" class="space-y-4" @submit="submit">
        <UFormField label="รหัสผ่านชั่วคราว" name="currentPassword">
          <UInput v-model="form.currentPassword" type="password" icon="i-lucide-lock" autocomplete="current-password" class="w-full" />
        </UFormField>
        <UFormField label="รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)" name="newPassword">
          <UInput v-model="form.newPassword" type="password" icon="i-lucide-lock" autocomplete="new-password" class="w-full" />
        </UFormField>
        <UFormField label="ยืนยันรหัสผ่านใหม่" name="confirmPassword">
          <UInput v-model="form.confirmPassword" type="password" icon="i-lucide-lock" autocomplete="new-password" class="w-full" />
        </UFormField>

        <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="error" role="alert" />

        <UButton type="submit" block size="lg" :loading="saving" label="บันทึกรหัสผ่านใหม่" />
        <UButton block color="neutral" variant="ghost" label="ออกจากระบบ" @click="logout" />
      </UForm>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { FetchError } from 'ofetch'

definePageMeta({ layout: false })
useHead({ title: 'ตั้งรหัสผ่านใหม่ · โปรแกรมเจ้ามือหวย ลาว · ไทย' })

const { fetch: refreshSession, clear } = useUserSession()

const schema = z.object({
  currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านชั่วคราว'),
  newPassword: z.string().min(8, 'อย่างน้อย 8 ตัวอักษร').max(256),
  confirmPassword: z.string()
})
  .refine(d => d.newPassword === d.confirmPassword, { path: ['confirmPassword'], message: 'รหัสผ่านไม่ตรงกัน' })
  .refine(d => d.newPassword !== d.currentPassword, { path: ['newPassword'], message: 'ต้องไม่ซ้ำกับรหัสชั่วคราว' })
type Schema = z.output<typeof schema>

const form = reactive<Schema>({ currentPassword: '', newPassword: '', confirmPassword: '' })
const saving = ref(false)
const error = ref('')

const submit = async ({ data }: FormSubmitEvent<Schema>) => {
  saving.value = true
  error.value = ''
  try {
    await $fetch('/api/me/password', { method: 'POST', body: { currentPassword: data.currentPassword, newPassword: data.newPassword } })
    await refreshSession()
    await navigateTo('/')
  } catch (e) {
    error.value = e instanceof FetchError && typeof e.data?.message === 'string' ? e.data.message : 'บันทึกไม่สำเร็จ กรุณาลองใหม่'
  } finally {
    saving.value = false
  }
}

const logout = async () => {
  await clear()
  await navigateTo('/login')
}
</script>
