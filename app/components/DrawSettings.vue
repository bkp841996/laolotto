<template>
  <UAlert
    v-if="!isAdmin"
    class="mb-4 sm:mb-6"
    color="neutral"
    variant="subtle"
    icon="i-lucide-eye"
    title="ดูได้อย่างเดียว"
    description="เฉพาะผู้ดูแล (Admin) เท่านั้นที่แก้อัตราจ่าย งบสู้ และเลขอั้นได้"
  />
  <div class="grid items-start gap-4 sm:gap-6 xl:grid-cols-2">
    <UCard>
      <template #header>
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">อัตราจ่าย / ส่วนลด / งบสู้</h2>
        <p class="mt-0.5 text-xs text-muted sm:text-sm">แก้แล้วบันทึกให้อัตโนมัติ</p>
      </template>
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField v-for="field in fields" :key="field.key" :label="field.label" :help="field.help">
          <UInputNumber
            :model-value="draw.settings[field.key]"
            :min="0"
            :max="field.max"
            :step="field.step"
            :disabled="!isAdmin"
            class="w-full"
            @update:model-value="value => setNumber(field.key, value, field.max)"
          />
        </UFormField>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">เลขอั้นจ่ายครึ่ง / ปิดรับ</h2>
        <p class="mt-0.5 text-xs text-muted sm:text-sm">ตั้งเลขที่จ่ายครึ่ง หรือปิดไม่รับแทง</p>
      </template>
      <div class="space-y-4">
        <UForm v-if="isAdmin" ref="restrictForm" :schema="schema" :state="restrict" class="space-y-3">
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="เลข" name="number">
              <UInput v-model="restrict.number" maxlength="2" inputmode="numeric" placeholder="เช่น 29" class="w-full" />
            </UFormField>
            <UFormField label="ฝั่ง" name="side">
              <USelect v-model="restrict.side" :items="sides" class="w-full" />
            </UFormField>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton color="warning" variant="soft" label="ตั้งเป็นจ่ายครึ่ง (½)" @click="run('half')" />
            <UButton color="error" variant="soft" label="ตั้งเป็นปิดรับ" @click="run('closed')" />
            <UButton color="neutral" variant="outline" label="ปลดล็อกเลขนี้" @click="run('clear')" />
          </div>
        </UForm>

        <USeparator v-if="isAdmin" />

        <div class="flex flex-wrap gap-2">
          <UBadge
            v-for="tag in tags"
            :key="tag.number"
            :color="tag.kind === 'closed' ? 'error' : 'warning'"
            variant="subtle"
            size="lg"
          >
            {{ tag.label }}
            <UButton v-if="isAdmin" icon="i-lucide-x" size="xs" color="neutral" variant="link" :aria-label="`ปลดล็อก ${tag.number}`" class="p-0" @click="clearTag(tag.number)" />
          </UBadge>
          <p v-if="!tags.length" class="text-sm text-muted">ยังไม่มีเลขอั้นหรือเลขปิดรับ</p>
        </div>
      </div>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { z } from 'zod'
import type { Form } from '@nuxt/ui'
import { normalizeNumber } from '#shared/lotto/engine'
import { applyRestriction, restrictionTags, type RestrictAction, type RestrictSide } from '~/lib/draw-view'

const { draw, save } = useDraw()
const { isAdmin } = useRole()

type NumericSetting = 'rateTop' | 'rateBottom' | 'discountPercent' | 'layoffDiscountPercent' | 'maxBudgetTop' | 'maxBudgetBottom'
const fields: { key: NumericSetting, label: string, help?: string, step: number, max?: number }[] = [
  { key: 'rateTop', label: 'อัตราจ่าย 2 ตัวบน (บาทละ)', step: 1 },
  { key: 'rateBottom', label: 'อัตราจ่าย 2 ตัวล่าง (บาทละ)', step: 1 },
  { key: 'discountPercent', label: 'ส่วนลดให้ลูกค้า / ค่าคอม (%)', step: 0.5, max: 100 },
  { key: 'layoffDiscountPercent', label: 'ส่วนลดเมื่อตัดส่งเจ้าใหญ่ (%)', step: 0.5, max: 100 },
  { key: 'maxBudgetTop', label: 'เพดานสู้สูงสุดฝั่งบน', help: '0 = เทียบยอดรับสุทธิ', step: 100 },
  { key: 'maxBudgetBottom', label: 'เพดานสู้สูงสุดฝั่งล่าง', help: '0 = เทียบยอดรับสุทธิ', step: 100 }
]

const setNumber = (key: NumericSetting, value: number | null | undefined, max?: number) => {
  const clean = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
  draw.value.settings[key] = max === undefined ? clean : Math.min(max, clean)
  save()
}

const sides: { value: RestrictSide, label: string }[] = [
  { value: 'both', label: 'ทั้งบนและล่าง' },
  { value: 'top', label: 'เฉพาะบน' },
  { value: 'bottom', label: 'เฉพาะล่าง' }
]

const schema = z.object({
  number: z.string().refine(v => normalizeNumber(v) !== null, 'กรอกเลข 2 หลัก (00-99)'),
  side: z.enum(['both', 'top', 'bottom'])
})
const form = useTemplateRef<Form<z.output<typeof schema>>>('restrictForm')
const restrict = reactive<{ number: string, side: RestrictSide }>({ number: '', side: 'both' })

const run = async (action: RestrictAction) => {
  // validate() shows field errors and rejects when invalid
  const valid = await form.value?.validate().then(() => true, () => false)
  const number = normalizeNumber(restrict.number)
  if (!valid || !number) return
  applyRestriction(draw.value.settings, number, action, restrict.side)
  restrict.number = ''
  save()
}

const clearTag = (number: string) => {
  applyRestriction(draw.value.settings, number, 'clear', 'both')
  save()
}

const tags = computed(() => restrictionTags(draw.value.settings))
</script>
