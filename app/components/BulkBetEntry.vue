<template>
  <UForm :schema="schema" :state="state" class="space-y-4" @submit="submit">
    <UFormField label="ชื่อลูกค้า / สายสำหรับโพยนี้" name="customer">
      <CustomerInput v-model="state.customer" />
    </UFormField>
    <UFormField label="วางข้อความโพย (รองรับหลายรูปแบบ)" name="text">
      <UTextarea v-model="state.text" :rows="7" :placeholder="placeholder" class="w-full" />
    </UFormField>

    <UAlert
      v-if="state.text.trim()"
      :color="preview.errors.length ? 'warning' : 'neutral'"
      variant="subtle"
      :title="`อ่านได้ ${preview.parsed.length} รายการ (บน ${fmt(preview.top)} ฿ | ล่าง ${fmt(preview.bottom)} ฿)`"
    >
      <template #description>
        <p v-if="preview.parsed.length">
          {{ preview.parsed.slice(0, 30).map(p => `${p.number} (${fmt(p.topAmount)}×${fmt(p.bottomAmount)})`).join(', ') }}{{ preview.parsed.length > 30 ? ' ...' : '' }}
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
import { parseBulkText } from '#shared/lotto/engine'
import { DEFAULT_CUSTOMER, fmt, uid } from '~/lib/draw-view'

const { draw, save } = useDraw()
const confirm = useConfirmDialog()

const schema = z.object({
  customer: z.string().max(200),
  text: z.string().refine(text => parseBulkText(text).parsed.length > 0, 'ไม่พบรายการที่สามารถนำเข้าได้')
})
type Schema = z.output<typeof schema>
const state = reactive<Schema>({ customer: '', text: '' })

const preview = computed(() => {
  const { parsed, errors } = parseBulkText(state.text)
  const top = parsed.reduce((sum, p) => sum + p.topAmount, 0)
  const bottom = parsed.reduce((sum, p) => sum + p.bottomAmount, 0)
  return { parsed, errors, top, bottom }
})

const placeholder = `ตัวอย่าง:
12=100
34 100x50 กลับ
56-78 = 50*50
89 บน 200 ล่าง 100
19ประตู 5 = 20x20
รูดหน้า 7 = 50`

const submit = async ({ data }: FormSubmitEvent<Schema>) => {
  const { parsed, errors } = parseBulkText(data.text)
  if (errors.length && !await confirm({
    title: 'มีบรรทัดที่อ่านไม่ได้',
    description: `มี ${errors.length} บรรทัดที่อ่านไม่ได้ ต้องการนำเข้าเฉพาะ ${parsed.length} รายการที่ถูกต้องหรือไม่?`
  })) return

  const customer = data.customer.trim() || DEFAULT_CUSTOMER
  for (const item of parsed) {
    draw.value.bets.push({ id: uid(), number: item.number, topAmount: item.topAmount, bottomAmount: item.bottomAmount, customer, createdAt: Date.now() })
  }
  const draft = state.text
  save(() => {
    if (state.text === draft) state.text = ''
  })
}
</script>
