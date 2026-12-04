<template>
  <UAlert
    v-if="!isAdmin"
    class="mb-4 sm:mb-6"
    color="neutral"
    variant="subtle"
    icon="i-lucide-eye"
    title="ดูได้อย่างเดียว"
    description="เฉพาะผู้ดูแล (Admin) เท่านั้นที่แก้อัตราจ่าย เพดาน และเลขอั้นได้"
  />
  <div class="grid items-start gap-4 sm:gap-6 xl:grid-cols-2">
    <UCard>
      <template #header>
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">อัตราจ่าย / เพดาน</h2>
        <p class="mt-0.5 text-xs text-muted sm:text-sm">อัตราจ่ายต่อ 1 บาท · เพดาน 0 = เทียบยอดรับสุทธิในมือ (โต๊ดคิดรวมทั้งกลุ่มเลขสลับ)</p>
      </template>
      <div class="space-y-4">
        <div v-for="type in THAI_TYPES" :key="type" class="grid grid-cols-[minmax(0,7rem)_1fr_1fr] items-end gap-3">
          <p class="pb-2 text-sm font-semibold text-highlighted">{{ THAI_TYPE_LABELS[type] }}</p>
          <UFormField label="อัตราจ่าย">
            <UInputNumber :model-value="draw.settings.rates[type]" :min="0" :disabled="!isAdmin" class="w-full" @update:model-value="v => setMap('rates', type, v)" />
          </UFormField>
          <UFormField label="เพดาน (บาท)">
            <UInputNumber :model-value="draw.settings.budgets[type]" :min="0" :step="1000" :disabled="!isAdmin" class="w-full" @update:model-value="v => setMap('budgets', type, v)" />
          </UFormField>
        </div>
        <USeparator />
        <UFormField
          label="กติกาโต๊ด"
          :help="draw.settings.todIncludesExact
            ? 'ตัวอย่าง: แทงโต๊ด 123 · ออก 123 → จ่ายโต๊ด · ออก 321 → จ่ายโต๊ด'
            : 'ตัวอย่าง: แทงโต๊ด 123 · ออก 123 → ไม่จ่ายโต๊ด (ถูกแค่ 3 ตัวบน) · ออก 321 → จ่ายโต๊ด'"
        >
          <USwitch
            :model-value="draw.settings.todIncludesExact"
            :disabled="!isAdmin"
            label="โต๊ดนับเลขตรงตัวด้วย"
            @update:model-value="setTodRule"
          />
        </UFormField>
        <USeparator />
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="ส่วนลดให้ลูกค้า / ค่าคอม (%)">
            <UInputNumber :model-value="draw.settings.discountPercent" :min="0" :max="100" :step="0.5" :disabled="!isAdmin" class="w-full" @update:model-value="v => setPercent('discountPercent', v)" />
          </UFormField>
          <UFormField label="ส่วนลดเมื่อตัดส่งเจ้าใหญ่ (%)">
            <UInputNumber :model-value="draw.settings.layoffDiscountPercent" :min="0" :max="100" :step="0.5" :disabled="!isAdmin" class="w-full" @update:model-value="v => setPercent('layoffDiscountPercent', v)" />
          </UFormField>
        </div>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="text-base font-semibold text-highlighted sm:text-lg">เลขอั้นจ่ายครึ่ง / ปิดรับ</h2>
        <p class="mt-0.5 text-xs text-muted sm:text-sm">ตั้งแยกตามประเภท (เลขปิดรับ = เตือนตอนคีย์ เหมือนหวยลาว)</p>
      </template>
      <div class="space-y-4">
        <UForm v-if="isAdmin" ref="thaiRestrictForm" :schema="schema" :state="restrict" class="space-y-3">
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="ประเภท" name="type">
              <USelect v-model="restrict.type" :items="typeItems" class="w-full" />
            </UFormField>
            <UFormField label="เลข" name="number">
              <UInput v-model="restrict.number" :maxlength="THAI_DIGITS[restrict.type]" inputmode="numeric" :placeholder="THAI_DIGITS[restrict.type] === 3 ? 'เช่น 123' : 'เช่น 29'" class="w-full" />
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
          <UBadge v-for="tag in tags" :key="`${tag.kind}:${tag.type}:${tag.number}`" :color="tag.kind === 'closed' ? 'error' : 'warning'" variant="subtle" size="lg">
            {{ tag.kind === 'closed' ? 'ปิดรับ' : 'จ่ายครึ่ง' }} {{ THAI_TYPE_LABELS[tag.type] }} {{ tag.number }}
            <UButton v-if="isAdmin" icon="i-lucide-x" size="xs" color="neutral" variant="link" :aria-label="`ปลดล็อก ${tag.number}`" class="p-0" @click="clear(tag.type, tag.number)" />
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
import { THAI_DIGITS, THAI_TYPE_LABELS, THAI_TYPES, validThaiNumber, type ThaiType } from '#shared/lotto/thai/state'

const { draw, save } = useThaiDraw()
const { isAdmin } = useRole()
const typeItems = THAI_TYPES.map(t => ({ value: t, label: THAI_TYPE_LABELS[t] }))

const clean = (value: number | null | undefined) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0)
const setMap = (key: 'rates' | 'budgets', type: ThaiType, value: number | null | undefined) => {
  draw.value.settings[key] = { ...draw.value.settings[key], [type]: clean(value) }
  save()
}
const setPercent = (key: 'discountPercent' | 'layoffDiscountPercent', value: number | null | undefined) => {
  draw.value.settings[key] = Math.min(100, clean(value))
  save()
}
const setTodRule = (value: boolean) => {
  draw.value.settings.todIncludesExact = value
  save()
}

const schema = z.object({ type: z.enum(THAI_TYPES), number: z.string() })
  .refine(d => validThaiNumber(d.type, d.number), { path: ['number'], message: 'จำนวนหลักไม่ตรงกับประเภท' })
const form = useTemplateRef<Form<z.output<typeof schema>>>('thaiRestrictForm')
const restrict = reactive<{ type: ThaiType, number: string }>({ type: 'top3', number: '' })

const without = (list: string[], number: string) => list.filter(n => n !== number)
const clear = (type: ThaiType, number: string) => {
  const s = draw.value.settings
  s.halfNumbers = { ...s.halfNumbers, [type]: without(s.halfNumbers[type], number) }
  s.closedNumbers = { ...s.closedNumbers, [type]: without(s.closedNumbers[type], number) }
  save()
}

const run = async (action: 'half' | 'closed' | 'clear') => {
  const valid = await form.value?.validate().then(() => true, () => false)
  if (!valid) return
  const { type, number } = restrict
  if (action === 'clear') {
    clear(type, number)
  } else {
    const s = draw.value.settings
    const target = action === 'half' ? 'halfNumbers' : 'closedNumbers'
    const other = action === 'half' ? 'closedNumbers' : 'halfNumbers'
    s[other] = { ...s[other], [type]: without(s[other][type], number) }
    s[target] = { ...s[target], [type]: [...without(s[target][type], number), number].sort() }
    save()
  }
  restrict.number = ''
}

const tags = computed(() => THAI_TYPES.flatMap(type => [
  ...draw.value.settings.closedNumbers[type].map(number => ({ kind: 'closed' as const, type, number })),
  ...draw.value.settings.halfNumbers[type].map(number => ({ kind: 'half' as const, type, number }))
]))
</script>
