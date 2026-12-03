<template>
  <UForm :schema="schema" :state="state" class="space-y-4" @submit="submit">
    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField label="ชื่อลูกค้า / สาย (ไม่บังคับ)" name="customer">
        <CustomerInput v-model="state.customer" />
      </UFormField>
      <UFormField label="รูปแบบการแทง" name="mode">
        <USelect v-model="state.mode" :items="[...modes]" class="w-full" />
      </UFormField>
    </div>

    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <UFormField label="เลข" name="number" class="col-span-2 sm:col-span-1">
        <UInput v-model="state.number" maxlength="2" inputmode="numeric" :placeholder="placeholder" :disabled="state.mode === 'doubles'" size="xl" class="w-full" :ui="{ base: 'text-center font-bold' }" />
      </UFormField>
      <UFormField label="ราคา บน (บาท)" name="top">
        <UInputNumber v-model="state.top" :min="0" size="xl" class="w-full" />
      </UFormField>
      <UFormField label="ราคา ล่าง (บาท)" name="bottom">
        <UInputNumber v-model="state.bottom" :min="0" size="xl" class="w-full" />
      </UFormField>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-xs text-muted">ใส่ราคาด่วน (บน=ล่าง):</span>
      <UButton v-for="amount in [10, 20, 50, 100, 500]" :key="amount" size="xs" color="neutral" variant="soft" :label="`${amount}×${amount}`" @click="quickPrice(amount)" />
    </div>

    <p v-if="numbers.length" class="text-sm text-muted">
      ชุดเลข ({{ numbers.length }} ตัว): {{ numbers.join(', ') }} | รวมยอดแทง {{ fmt(numbers.length * (state.top + state.bottom)) }} ฿
    </p>
    <UAlert v-if="hits.closed.length" color="error" variant="subtle" icon="i-lucide-ban" :title="`คำเตือน: เลข ${hits.closed.join(', ')} ถูกตั้งค่าเป็น “ปิดรับ”`" />
    <UAlert v-else-if="hits.half.length" color="warning" variant="subtle" icon="i-lucide-info" :title="`หมายเหตุ: เลข ${hits.half.join(', ')} เป็นเลขอั้นจ่ายครึ่ง (½)`" />

    <UButton type="submit" block size="lg" label="บันทึกรายการ" />
  </UForm>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { expandNumbers } from '#shared/lotto/engine'
import { DEFAULT_CUSTOMER, fmt, hitRestrictions, uid } from '~/lib/draw-view'

const { draw, save } = useDraw()
const confirm = useConfirmDialog()

const modes = [
  { value: 'single', label: 'เลขตรง' },
  { value: 'reverse', label: 'กลับเลข (เช่น 12 กลับ 21)' },
  { value: 'door19', label: '19 ประตู (ใส่เลข 1 หลัก)' },
  { value: 'front', label: 'รูดหน้า (ใส่เลข 1 หลัก)' },
  { value: 'back', label: 'รูดหลัง (ใส่เลข 1 หลัก)' },
  { value: 'doubles', label: 'เลขเบิ้ล (00–99)' }
] as const
type Mode = typeof modes[number]['value']

const schema = z.object({
  customer: z.string().max(200),
  mode: z.enum(['single', 'reverse', 'door19', 'front', 'back', 'doubles']),
  number: z.string(),
  top: z.number().min(0),
  bottom: z.number().min(0)
}).superRefine((data, ctx) => {
  if (!expandNumbers(data.number, data.mode).length) ctx.addIssue({ code: 'custom', path: ['number'], message: 'กรอกตัวเลขให้ถูกต้อง' })
  if (data.top <= 0 && data.bottom <= 0) ctx.addIssue({ code: 'custom', path: ['top'], message: 'กรอกราคา บน หรือ ล่าง อย่างน้อย 1 ช่อง' })
})
type Schema = z.output<typeof schema>

const state = reactive<Schema>({ customer: '', mode: 'single', number: '', top: 0, bottom: 0 })

const placeholder = computed(() => ({ doubles: 'อัตโนมัติ', door19: '0-9', front: '0-9', back: '0-9' } as Partial<Record<Mode, string>>)[state.mode] ?? '00-99')
const numbers = computed(() => expandNumbers(state.number, state.mode))
const hits = computed(() => hitRestrictions(numbers.value, state.top, state.bottom, draw.value.settings))

const quickPrice = (amount: number) => {
  state.top = amount
  state.bottom = amount
}

const submit = async ({ data }: FormSubmitEvent<Schema>) => {
  const nums = expandNumbers(data.number, data.mode)
  const closed = hitRestrictions(nums, data.top, data.bottom, draw.value.settings).closed
  if (closed.length && !await confirm({ title: 'มีเลขปิดรับ', description: `เลข ${closed.join(', ')} ถูกตั้งค่า "ปิดรับ" ไว้ ต้องการบันทึกอยู่หรือไม่?` })) return

  const customer = data.customer.trim() || DEFAULT_CUSTOMER
  for (const number of nums) {
    draw.value.bets.push({ id: uid(), number, topAmount: data.top, bottomAmount: data.bottom, customer, createdAt: Date.now() })
  }
  // Keep the draft if the save fails or the user already started typing the next entry.
  const draft = { number: state.number, top: state.top, bottom: state.bottom }
  save(() => {
    if (state.number !== draft.number || state.top !== draft.top || state.bottom !== draft.bottom) return
    Object.assign(state, { number: '', top: 0, bottom: 0 })
  })
}
</script>
