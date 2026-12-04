<template>
  <div class="relative grid min-h-screen place-items-center bg-default p-6">
    <ColorModeSwitch class="absolute right-4 top-4" />

    <UCard class="w-full max-w-sm shadow-lg" :ui="{ header: 'py-5 sm:py-6', body: 'sm:p-6' }">
      <template #header>
        <div class="text-center">
          <img src="/favicon.svg" alt="" class="mx-auto mb-3 size-16 rounded-2xl shadow-md" width="64" height="64">
          <h1 class="text-2xl font-bold text-highlighted">{{ heading }}</h1>
          <p class="mt-1 text-sm text-muted">{{ subheading }}</p>
        </div>
      </template>

      <UForm v-if="step === 'password'" :schema="schema" :state="state" class="space-y-4" @submit="submit">
        <UFormField label="ชื่อผู้ใช้" name="username">
          <UInput v-model="state.username" icon="i-lucide-user" autocomplete="username" class="w-full" />
        </UFormField>
        <UFormField label="รหัสผ่าน" name="password">
          <UInput v-model="state.password" icon="i-lucide-lock" type="password" autocomplete="current-password" class="w-full" />
        </UFormField>

        <NuxtTurnstile ref="turnstile" v-model="token" class="flex justify-center" :options="{ theme: colorMode.value === 'dark' ? 'dark' : 'light', language: 'th' }" />

        <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="error" role="alert" />

        <UButton type="submit" block size="lg" :loading="loading" label="เข้าสู่ระบบ" />
      </UForm>

      <form v-else class="space-y-4" @submit.prevent="verify">
        <div v-if="step === 'setup' && setup" class="space-y-3 text-center">
          <ol class="space-y-1 text-left text-sm text-muted">
            <li>1. เปิดแอป Authenticator (Google Authenticator, Microsoft Authenticator ฯลฯ)</li>
            <li>2. สแกน QR ด้านล่าง หรือกรอกรหัสลับเอง</li>
            <li>3. ใส่รหัส 6 หลักที่แอปแสดง</li>
          </ol>
          <!-- SVG generated locally by uqr from our own otpauth URI -->
          <div class="mx-auto w-48 rounded-lg bg-white p-2" v-html="qrSvg" />
          <UInput :model-value="setup.secret" readonly size="sm" class="w-full" :ui="{ base: 'text-center font-mono tracking-wider' }" aria-label="รหัสลับสำหรับกรอกเอง" />
        </div>

        <UFormField label="รหัสยืนยัน 6 หลัก" class="flex flex-col items-center">
          <UPinInput v-model="code" :length="6" otp type="number" size="xl" autofocus @complete="verify" />
        </UFormField>

        <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="error" role="alert" />

        <UButton type="submit" block size="lg" :loading="loading" :disabled="code.length < 6" label="ยืนยัน" />
        <UButton block color="neutral" variant="ghost" label="กลับไปหน้าเข้าสู่ระบบ" @click="restart" />
      </form>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { FetchError } from 'ofetch'
import { renderSVG } from 'uqr'

definePageMeta({ layout: false })
useHead({ title: 'เข้าสู่ระบบ · โปรแกรมเจ้ามือหวย ลาว · ไทย' })

type LoginResponse = { step: 'done' } | { step: 'verify' } | { step: 'setup', secret: string, uri: string }

const colorMode = useColorMode()
const { fetch: refreshSession, clear } = useUserSession()

const schema = z.object({
  username: z.string().trim().min(1, 'กรุณากรอกชื่อผู้ใช้').max(64),
  password: z.string().min(1, 'กรุณากรอกรหัสผ่าน').max(256)
})
type Schema = z.output<typeof schema>

const state = reactive<Schema>({ username: '', password: '' })
const token = ref('')
const turnstile = ref<{ reset: () => void }>()
const loading = ref(false)
const error = ref('')
const step = ref<'password' | 'setup' | 'verify'>('password')
const setup = ref<{ secret: string, uri: string }>()
const code = ref<number[]>([])

const qrSvg = computed(() => setup.value ? renderSVG(setup.value.uri, { border: 1 }) : '')
const heading = computed(() => ({ password: 'เข้าสู่ระบบ', setup: 'ตั้งค่า 2FA', verify: 'ยืนยันตัวตน' })[step.value])
const subheading = computed(() => ({
  password: 'โปรแกรมเจ้ามือหวย ลาว · ไทย',
  setup: 'ต้องตั้งค่าครั้งแรกก่อนเข้าใช้งาน',
  verify: 'ใส่รหัส 6 หลักจากแอป Authenticator'
})[step.value])

const message = (e: unknown, fallback: string) =>
  e instanceof FetchError && typeof e.data?.message === 'string' ? e.data.message : fallback

const finish = async () => {
  await refreshSession()
  await navigateTo('/')
}

const submit = async ({ data }: FormSubmitEvent<Schema>) => {
  if (!token.value) {
    error.value = 'กรุณารอการยืนยันว่าไม่ใช่บอทสักครู่'
    return
  }
  loading.value = true
  error.value = ''
  try {
    const res = await $fetch<LoginResponse>('/api/auth/login', { method: 'POST', body: { ...data, token: token.value } })
    if (res.step === 'done') return await finish()
    setup.value = res.step === 'setup' ? { secret: res.secret, uri: res.uri } : undefined
    code.value = []
    step.value = res.step
  } catch (e) {
    error.value = message(e, 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่')
  } finally {
    // A Turnstile token is single-use.
    turnstile.value?.reset()
    token.value = ''
    loading.value = false
  }
}

const verify = async () => {
  if (code.value.length < 6 || loading.value) return
  loading.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/2fa', { method: 'POST', body: { code: code.value.join('') } })
    await finish()
  } catch (e) {
    error.value = message(e, 'ยืนยันไม่สำเร็จ กรุณาลองใหม่')
    code.value = []
    // Session expired or too many attempts: start over with password + Turnstile.
    if (e instanceof FetchError && e.statusCode === 401) {
      step.value = 'password'
      state.password = ''
    }
  } finally {
    loading.value = false
  }
}

const restart = async () => {
  await clear()
  step.value = 'password'
  state.password = ''
  error.value = ''
}
</script>
