<template>
  <div class="space-y-4">
    <p class="text-sm text-muted">บันทึกเลขที่ส่งต่อให้เจ้าใหญ่ (ยอดในมือและความเสี่ยงจะหักออกให้อัตโนมัติ)</p>
    <UForm :schema="schema" :state="state" class="space-y-4" @submit="submit">
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <UFormField label="ประเภท" name="type" class="col-span-2 sm:col-span-1">
          <USelect v-model="state.type" :items="typeItems" class="w-full" />
        </UFormField>
        <UFormField label="เลข" name="number">
          <UInput v-model="state.number" :maxlength="THAI_DIGITS[state.type]" inputmode="numeric" :placeholder="THAI_DIGITS[state.type] === 3 ? '000-999' : '00-99'" class="w-full" :ui="{ base: 'text-center font-bold' }" />
        </UFormField>
        <UFormField label="ยอดตัดส่ง (บาท)" name="amount">
          <UInputNumber v-model="state.amount" :min="0" class="w-full" />
        </UFormField>
      </div>
      <UButton type="submit" block size="lg" color="warning" label="บันทึกตัดส่งออก" />
    </UForm>

    <div class="space-y-2">
      <h4 class="text-sm font-semibold text-highlighted">รายการที่ตัดส่งออกแล้ว</h4>
      <p v-if="!layoffs.length" class="text-xs text-muted">ยังไม่มีรายการตัดส่งออก</p>
      <div v-for="layoff in layoffs" :key="layoff.id" class="flex items-center justify-between gap-2 rounded-md border border-default px-3 py-2 text-sm">
        <div class="flex flex-wrap items-center gap-2">
          <UBadge color="neutral" variant="outline" size="sm">{{ THAI_TYPE_LABELS[layoff.type] }}</UBadge>
          <UBadge color="neutral" variant="soft" class="font-bold">{{ layoff.number }}</UBadge>
          <strong>{{ fmt(layoff.amount) }}</strong>
          <UBadge v-if="layoff.isAutoCut" size="sm" color="info" variant="subtle">อัตโนมัติ</UBadge>
        </div>
        <UButton size="xs" color="error" variant="outline" label="ลบ" @click="remove(layoff.id)" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { THAI_DIGITS, THAI_TYPE_LABELS, THAI_TYPES, validThaiNumber, type ThaiType } from '#shared/lotto/thai/state'
import { fmt, uid } from '~/lib/draw-view'

const { draw, save } = useThaiDraw()
const typeItems = THAI_TYPES.map(t => ({ value: t, label: THAI_TYPE_LABELS[t] }))

const schema = z.object({
  type: z.enum(THAI_TYPES),
  number: z.string(),
  amount: z.number().gt(0, 'กรอกยอดตัดส่ง')
}).refine(d => validThaiNumber(d.type, d.number), { path: ['number'], message: 'จำนวนหลักไม่ตรงกับประเภท' })
type Schema = z.output<typeof schema>
const state = reactive<{ type: ThaiType, number: string, amount: number }>({ type: 'top3', number: '', amount: 0 })

const submit = ({ data }: FormSubmitEvent<Schema>) => {
  draw.value.layoffs.push({ id: uid(), type: data.type, number: data.number, amount: data.amount })
  const draft = { ...state }
  save(() => {
    if (state.number === draft.number && state.amount === draft.amount) Object.assign(state, { number: '', amount: 0 })
  })
}

const remove = (id: string) => {
  draw.value.layoffs = draw.value.layoffs.filter(l => l.id !== id)
  save()
}

const layoffs = computed(() => draw.value.layoffs.slice().reverse())
</script>
