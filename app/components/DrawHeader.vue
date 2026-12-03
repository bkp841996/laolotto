<template>
  <UCard :ui="{ body: 'flex flex-col gap-5 p-4 sm:p-6 lg:flex-row lg:items-end lg:justify-between' }">
    <div class="min-w-0 space-y-3">
      <UBadge color="neutral" variant="outline" icon="i-lucide-sparkles" label="ภาพรวมงวด" />
      <div>
        <h1 class="text-xl font-bold leading-tight text-highlighted sm:text-2xl">โปรแกรมคำนวณเจ้ามือหวยลาว</h1>
        <p class="mt-1 text-sm text-muted">จัดการโพย 2 ตัวบน–ล่าง คำนวณความเสี่ยง ตัดส่ง และสรุปผลได้ผลเสีย</p>
      </div>
      <UFormField label="งวดปัจจุบัน" class="sm:max-w-xs">
        <UInput v-model="draw.drawName" icon="i-lucide-calendar" placeholder="เช่น 27/11/2026" class="w-full" @update:model-value="save()" />
      </UFormField>
    </div>

    <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:justify-end">
      <UButton icon="i-lucide-refresh-cw" color="neutral" variant="outline" label="โหลดล่าสุด" class="justify-center" @click="refresh()" />
      <UButton icon="i-lucide-download" color="neutral" variant="outline" label="ส่งออก CSV" class="justify-center" @click="exportCsv" />
      <UButton icon="i-lucide-settings" color="neutral" variant="outline" label="ตั้งค่างวด / เลขอั้น" to="/draw-settings" class="justify-center" />
      <UButton icon="i-lucide-rotate-ccw" color="error" variant="outline" label="เริ่มงวดใหม่" class="justify-center" @click="resetDraw" />
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { initialDraw } from '#shared/lotto/state'
import { buildCsv, csvFileName } from '~/lib/draw-view'

const { draw, book, save, refresh } = useDraw()
const controls = useLottoControls()
const confirm = useConfirmDialog()

const exportCsv = () => {
  const url = URL.createObjectURL(new Blob([buildCsv(book.value)], { type: 'text/csv;charset=utf-8;' }))
  const link = document.createElement('a')
  link.href = url
  link.download = csvFileName(draw.value.drawName)
  link.click()
  URL.revokeObjectURL(url)
}

const resetDraw = async () => {
  const ok = await confirm({
    title: 'เริ่มงวดใหม่?',
    description: 'ล้างโพย รายการตัดส่ง และผลรางวัลทั้งหมด (การตั้งค่าอัตราจ่ายจะยังอยู่)',
    confirmLabel: 'เริ่มงวดใหม่',
    danger: true
  })
  if (!ok) return
  Object.assign(draw.value, initialDraw(draw.value.settings))
  controls.value.selectedGridNumber = null
  save(undefined, true)
}
</script>
