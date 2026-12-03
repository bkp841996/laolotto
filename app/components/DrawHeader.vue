<template>
  <UCard :ui="{ body: 'flex flex-col gap-5 p-4 sm:p-6 lg:flex-row lg:items-end lg:justify-between' }">
    <div class="min-w-0 space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <UBadge color="neutral" variant="outline" icon="i-lucide-sparkles" label="ภาพรวมงวด" />
        <UBadge v-if="draw.closed" color="error" variant="subtle" icon="i-lucide-lock" label="ปิดรับโพยแล้ว" />
        <UBadge v-else color="success" variant="subtle" icon="i-lucide-lock-open" label="เปิดรับโพย" />
      </div>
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
      <template v-if="isAdmin">
        <UButton
          :icon="draw.closed ? 'i-lucide-lock-open' : 'i-lucide-lock'"
          :color="draw.closed ? 'success' : 'warning'"
          variant="outline"
          :label="draw.closed ? 'เปิดรับโพย' : 'ปิดรับโพย'"
          class="justify-center"
          @click="toggleClosed"
        />
        <UButton icon="i-lucide-rotate-ccw" color="error" variant="outline" label="เริ่มงวดใหม่" class="justify-center" @click="resetDraw" />
      </template>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { initialDraw } from '#shared/lotto/state'
import { buildCsv, csvFileName } from '~/lib/draw-view'

const { draw, book, save, refresh } = useDraw()
const controls = useLottoControls()
const confirm = useConfirmDialog()
const { isAdmin } = useRole()

const toggleClosed = async () => {
  const closing = !draw.value.closed
  const ok = await confirm(closing
    ? { title: 'ปิดรับโพย?', description: 'หลังปิดจะเพิ่มหรือลบโพยไม่ได้ (ยังตัดส่งและใส่ผลรางวัลได้)', confirmLabel: 'ปิดรับโพย' }
    : { title: 'เปิดรับโพยอีกครั้ง?', description: 'ทุกคนจะเพิ่มและลบโพยได้ตามปกติ', confirmLabel: 'เปิดรับโพย' })
  if (!ok) return
  draw.value.closed = closing
  save()
}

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
    description: 'งวดปัจจุบันจะถูกเก็บไว้ในเมนู "ประวัติงวด" แล้วล้างโพย รายการตัดส่ง และผลรางวัล (การตั้งค่าอัตราจ่ายยังอยู่)',
    confirmLabel: 'เริ่มงวดใหม่',
    danger: true
  })
  if (!ok) return
  Object.assign(draw.value, initialDraw(draw.value.settings))
  controls.value.selectedGridNumber = null
  save(undefined, true)
}
</script>
