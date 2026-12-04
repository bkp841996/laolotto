<template>
  <UForm :schema="schema" :state="state" class="space-y-4" @submit="submit">
    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField label="ชื่อลูกค้า / สาย (ไม่บังคับ)" name="customer">
        <ThaiCustomerInput v-model="state.customer" />
      </UFormField>
      <UFormField label="รูปแบบการแทง" name="mode">
        <USelect v-model="state.mode" :items="[...modes]" class="w-full" />
      </UFormField>
    </div>

    <UFormField label="เลข (2 หรือ 3 หลัก)" name="number">
      <UInput
        v-model="state.number"
        maxlength="3"
        inputmode="numeric"
        :placeholder="placeholder"
        :disabled="state.mode === 'doubles'"
        size="xl"
        class="w-full"
        :ui="{ base: 'text-center text-lg font-bold tracking-widest' }"
      />
    </UFormField>

    <div class="grid grid-cols-2 gap-3" :class="digits === 3 ? 'sm:grid-cols-4' : ''">
      <UFormField v-for="type in types" :key="type" :label="`${THAI_TYPE_LABELS[type]} (บาท)`" :name="type">
        <UInputNumber v-model="state.amounts[type]" :min="0" size="lg" class="w-full" />
      </UFormField>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-xs text-muted">ราคาด่วน ({{ quickLabel }}):</span>
      <UButton v-for="amount in [5, 10, 20, 50, 100]" :key="amount" size="xs" color="neutral" variant="soft" :label="`${amount}×${amount}`" @click="quickPrice(amount)" />
    </div>

    <p v-if="numbers.length" class="text-sm text-muted">
      ชุดเลข ({{ numbers.length }} ตัว): {{ numbers.slice(0, 30).join(', ') }}{{ numbers.length > 30 ? ' …' : '' }} | รวมยอดแทง {{ fmt(total) }} ฿
    </p>
    <UAlert v-if="hits.closed.length" color="error" variant="subtle" icon="i-lucide-ban" :title="`คำเตือน: ${hits.closed.join(', ')} ถูกตั้งเป็นเลขปิดรับ`" />
    <UAlert v-else-if="hits.half.length" color="warning" variant="subtle" icon="i-lucide-info" :title="`หมายเหตุ: ${hits.half.join(', ')} เป็นเลขอั้นจ่ายครึ่ง`" />

    <UButton type="submit" block size="lg" label="บันทึกรายการ" />
  </UForm>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { customerName, expandThai, type ThaiEntryMode } from '#shared/lotto/thai/engine'
import { THAI_DIGITS, THAI_TYPE_LABELS, THAI_TYPES, type ThaiType } from '#shared/lotto/thai/state'
import { fmt, uid } from '~/lib/draw-view'

const { draw, save } = useThaiDraw()
const confirm = useConfirmDialog()

const modes = [
  { value: 'single', label: 'เลขตรง' },
  { value: 'reverse', label: 'กลับเลข (3 ตัว 6 กลับ / 2 ตัว 2 กลับ)' },
  { value: 'door19', label: '19 ประตู (2 ตัว ใส่เลข 1 หลัก)' },
  { value: 'front', label: 'รูดหน้า (2 ตัว ใส่เลข 1 หลัก)' },
  { value: 'back', label: 'รูดหลัง (2 ตัว ใส่เลข 1 หลัก)' },
  { value: 'doubles', label: 'เลขเบิ้ล 2 ตัว (00–99)' }
] as const

const amountsSchema = z.object(Object.fromEntries(THAI_TYPES.map(t => [t, z.number().min(0)])) as Record<ThaiType, z.ZodNumber>)
const schema = z.object({
  customer: z.string().max(200),
  mode: z.enum(['single', 'reverse', 'door19', 'front', 'back', 'doubles']),
  number: z.string(),
  amounts: amountsSchema
}).superRefine((data, ctx) => {
  const nums = expandThai(data.number, data.mode)
  if (!nums.length) ctx.addIssue({ code: 'custom', path: ['number'], message: 'กรอกเลข 2 หรือ 3 หลักให้ถูกต้อง' })
  const digits = nums[0]?.length ?? 0
  const applicable = THAI_TYPES.filter(t => THAI_DIGITS[t] === digits)
  if (nums.length && applicable.every(t => data.amounts[t] <= 0)) {
    ctx.addIssue({ code: 'custom', path: [applicable[0] ?? 'number'], message: 'กรอกราคาอย่างน้อย 1 ช่อง' })
  }
})
type Schema = z.output<typeof schema>

const emptyAmounts = () => Object.fromEntries(THAI_TYPES.map(t => [t, 0])) as Record<ThaiType, number>
const state = reactive<Schema>({ customer: '', mode: 'single', number: '', amounts: emptyAmounts() })

const numbers = computed(() => expandThai(state.number, state.mode as ThaiEntryMode))
// 2-digit modes always produce 2-digit numbers; otherwise follow what was typed
const digits = computed<2 | 3>(() => (numbers.value[0]?.length ?? state.number.trim().length) === 3 ? 3 : 2)
const types = computed(() => THAI_TYPES.filter(t => THAI_DIGITS[t] === digits.value))
const quickLabel = computed(() => digits.value === 3 ? 'บน×โต๊ด' : 'บน×ล่าง')
const placeholder = computed(() => ({ doubles: 'อัตโนมัติ', door19: '0-9', front: '0-9', back: '0-9' } as Record<string, string>)[state.mode] ?? 'เช่น 123 หรือ 12')
const total = computed(() => numbers.value.length * types.value.reduce((s, t) => s + state.amounts[t], 0))

const hits = computed(() => {
  const closed: string[] = []
  const half: string[] = []
  for (const n of numbers.value) {
    for (const t of types.value) {
      if (state.amounts[t] <= 0) continue
      if (draw.value.settings.closedNumbers[t].includes(n)) closed.push(`${THAI_TYPE_LABELS[t]} ${n}`)
      else if (draw.value.settings.halfNumbers[t].includes(n)) half.push(`${THAI_TYPE_LABELS[t]} ${n}`)
    }
  }
  return { closed, half }
})

const quickPrice = (amount: number) => {
  const [first, second] = types.value
  if (first) state.amounts[first] = amount
  if (second) state.amounts[second] = amount
}

const submit = async ({ data }: FormSubmitEvent<Schema>) => {
  if (hits.value.closed.length && !await confirm({ title: 'มีเลขปิดรับ', description: `${hits.value.closed.join(', ')} ถูกตั้งเป็นเลขปิดรับ ต้องการบันทึกอยู่หรือไม่?` })) return
  const customer = customerName(data.customer)
  for (const number of expandThai(data.number, data.mode)) {
    for (const type of THAI_TYPES) {
      if (THAI_DIGITS[type] !== number.length || data.amounts[type] <= 0) continue
      draw.value.bets.push({ id: uid(), type, number, amount: data.amounts[type], customer, createdAt: Date.now() })
    }
  }
  // Keep the draft if the save fails or the user already started typing the next entry.
  const draft = state.number
  save(() => {
    if (state.number !== draft) return
    state.number = ''
    state.amounts = emptyAmounts()
  })
}
</script>
