<template>
  <div class="space-y-4">
    <p class="text-sm text-muted">
      ใช้บันทึกเลขที่เจ้ามือส่งต่อให้เจ้าใหญ่เพื่อลดความเสี่ยง (ยอดรับสุทธิและยอดจ่ายความเสี่ยงจะหักออกให้อัตโนมัติ)
    </p>
    <UForm :schema="schema" :state="state" class="space-y-4" @submit="submit">
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <UFormField label="เลขที่ตัดส่ง" name="number" class="col-span-2 sm:col-span-1">
          <UInput v-model="state.number" maxlength="2" inputmode="numeric" placeholder="00-99" size="xl" class="w-full" :ui="{ base: 'text-center font-bold' }" />
        </UFormField>
        <UFormField label="ตัดส่ง บน (บาท)" name="top">
          <UInputNumber v-model="state.top" :min="0" size="xl" class="w-full" />
        </UFormField>
        <UFormField label="ตัดส่ง ล่าง (บาท)" name="bottom">
          <UInputNumber v-model="state.bottom" :min="0" size="xl" class="w-full" />
        </UFormField>
      </div>
      <UButton type="submit" block size="lg" color="warning" label="บันทึกตัดส่งออก" />
    </UForm>

    <div class="space-y-2">
      <h4 class="text-sm font-semibold text-highlighted">รายการที่ตัดส่งออกแล้ว</h4>
      <p v-if="!layoffs.length" class="text-xs text-muted">ยังไม่มีรายการตัดส่งออก</p>
      <div v-for="layoff in layoffs" :key="layoff.id" class="flex items-center justify-between gap-2 rounded-md border border-default px-3 py-2 text-sm">
        <div class="flex items-center gap-2">
          <UBadge color="neutral" variant="soft" class="font-bold">{{ layoff.number }}</UBadge>
          <span>บน <strong>{{ fmt(layoff.topAmount) }}</strong> | ล่าง <strong>{{ fmt(layoff.bottomAmount) }}</strong></span>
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
import { normalizeNumber } from '#shared/lotto/engine'
import { fmt, uid } from '~/lib/draw-view'

const { draw, save } = useDraw()

const schema = z.object({
  number: z.string().refine(v => normalizeNumber(v) !== null, 'กรอกเลข 2 หลักให้ถูกต้อง'),
  top: z.number().min(0),
  bottom: z.number().min(0)
}).refine(d => d.top > 0 || d.bottom > 0, { path: ['top'], message: 'กรอกยอดตัดส่ง บน หรือ ล่าง' })
type Schema = z.output<typeof schema>
const state = reactive<Schema>({ number: '', top: 0, bottom: 0 })

const submit = ({ data }: FormSubmitEvent<Schema>) => {
  const number = normalizeNumber(data.number)
  if (!number) return
  draw.value.layoffs.push({ id: uid(), number, topAmount: data.top, bottomAmount: data.bottom })
  const draft = { ...state }
  save(() => {
    if (state.number === draft.number && state.top === draft.top && state.bottom === draft.bottom) {
      Object.assign(state, { number: '', top: 0, bottom: 0 })
    }
  })
}

const remove = (id: string) => {
  draw.value.layoffs = draw.value.layoffs.filter(l => l.id !== id)
  save()
}

const layoffs = computed(() => draw.value.layoffs.slice().reverse())
</script>
