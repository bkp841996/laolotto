<template>
  <UForm :schema="schema" :state="state" class="space-y-4" @submit="submit">
    <UFormField label="ชื่อลูกค้า / สายสำหรับโพยนี้" name="customer">
      <ThaiCustomerInput v-model="state.customer" />
    </UFormField>
    <UFormField label="วางข้อความโพย (รองรับหลายรูปแบบ)" name="text">
      <UTextarea v-model="state.text" :rows="8" :placeholder="placeholder" class="w-full" />
    </UFormField>

    <UAlert
      v-if="state.text.trim()"
      :color="preview.errors.length ? 'warning' : 'neutral'"
      variant="subtle"
      :title="`อ่านได้ ${preview.parsed.length} รายการ รวม ${fmt(preview.total)} ฿`"
    >
      <template #description>
        <p v-if="preview.parsed.length">
          {{ previewText }}
        </p>
        <div v-if="preview.errors.length" class="mt-1 text-error">
          <p>บรรทัดที่อ่านไม่ได้ ({{ preview.errors.length }}):</p>
          <p v-for="error in preview.errors" :key="error.lineNo">บรรทัด {{ error.lineNo }}: "{{ error.line }}"</p>
        </div>
      </template>
    </UAlert>

    <UButton type="submit" block size="lg" label="นำเข้าโพยทั้งหมด" />
  </UForm>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { customerName, parseThaiBulk } from '#shared/lotto/thai/engine'
import { THAI_TYPE_LABELS } from '#shared/lotto/thai/state'
import { fmt, uid } from '~/lib/draw-view'

const { draw, save } = useThaiDraw()
const confirm = useConfirmDialog()

const schema = z.object({
  customer: z.string().max(200),
  text: z.string().refine(text => parseThaiBulk(text).parsed.length > 0, 'ไม่พบรายการที่สามารถนำเข้าได้')
})
type Schema = z.output<typeof schema>
const state = reactive<Schema>({ customer: '', text: '' })

const preview = computed(() => {
  const result = parseThaiBulk(state.text)
  return { ...result, total: result.parsed.reduce((s, p) => s + p.amount, 0) }
})
const previewText = computed(() => preview.value.parsed.slice(0, 30)
  .map(p => `${THAI_TYPE_LABELS[p.type]} ${p.number}=${fmt(p.amount)}`).join(', ') + (preview.value.parsed.length > 30 ? ' …' : ''))

const placeholder = `ตัวอย่าง:
123=50*20        (3 ตัวบน 50 × โต๊ด 20)
456 บน 30 โต๊ด 10
789 หน้า 40 ท้าย 40
12=100*50        (2 ตัวบน 100 × ล่าง 50)
34 ล่าง 25
123 กลับ = 10     (6 กลับ)`

const submit = async ({ data }: FormSubmitEvent<Schema>) => {
  const { parsed, errors } = parseThaiBulk(data.text)
  if (errors.length && !await confirm({
    title: 'มีบรรทัดที่อ่านไม่ได้',
    description: `มี ${errors.length} บรรทัดที่อ่านไม่ได้ ต้องการนำเข้าเฉพาะ ${parsed.length} รายการที่ถูกต้องหรือไม่?`
  })) return
  const customer = customerName(data.customer)
  for (const item of parsed) draw.value.bets.push({ id: uid(), ...item, customer, createdAt: Date.now() })
  const draft = state.text
  save(() => {
    if (state.text === draft) state.text = ''
  })
}
</script>
