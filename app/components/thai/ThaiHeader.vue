<template>
  <UCard :ui="{ body: 'flex flex-col gap-5 p-4 sm:p-6 lg:flex-row lg:items-end lg:justify-between' }">
    <div class="min-w-0 space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <UBadge color="primary" variant="subtle" label="🇹🇭 หวยไทย · 3 ตัว + 2 ตัว" />
        <UBadge v-if="draw.closed" color="error" variant="subtle" icon="i-lucide-lock" label="ปิดรับโพยแล้ว" />
        <UBadge v-else color="success" variant="subtle" icon="i-lucide-lock-open" label="เปิดรับโพย" />
      </div>
      <div>
        <h1 class="text-xl font-bold leading-tight text-highlighted sm:text-2xl">เจ้ามือหวยไทย</h1>
        <p class="mt-1 text-sm text-muted">3 ตัวบน · โต๊ด · 3 ตัวหน้า · 3 ตัวท้าย · 2 ตัวบน · 2 ตัวล่าง</p>
      </div>
      <UFormField label="งวดปัจจุบัน" class="sm:max-w-xs">
        <UInput v-model="draw.drawName" icon="i-lucide-calendar" placeholder="เช่น 16/12/2569" class="w-full" @update:model-value="save()" />
      </UFormField>
    </div>

    <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:justify-end">
      <UButton icon="i-lucide-refresh-cw" color="neutral" variant="outline" label="โหลดล่าสุด" class="justify-center" @click="refresh()" />
      <UButton icon="i-lucide-download" color="neutral" variant="outline" label="ส่งออก CSV" class="justify-center" @click="exportCsv" />
      <UButton icon="i-lucide-settings" color="neutral" variant="outline" label="ตั้งค่างวด / เลขอั้น" to="/thai/settings" class="justify-center" />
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
import { buildThaiCsv } from '#shared/lotto/thai/engine'
import { initialThaiDraw } from '#shared/lotto/thai/state'

const { draw, book, save, refresh } = useThaiDraw()
const confirm = useConfirmDialog()
const { isAdmin } = useRole()

const exportCsv = () => {
  const url = URL.createObjectURL(new Blob([buildThaiCsv(book.value)], { type: 'text/csv;charset=utf-8;' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `thai-lotto-${(draw.value.drawName || 'draw').replace(/[/\\:*?"<>|]/g, '-')}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

const toggleClosed = async () => {
  const closing = !draw.value.closed
  const ok = await confirm(closing
    ? { title: 'ปิดรับโพยหวยไทย?', description: 'หลังปิดจะเพิ่มหรือลบโพยไม่ได้ (ยังตัดส่งและใส่ผลรางวัลได้)', confirmLabel: 'ปิดรับโพย' }
    : { title: 'เปิดรับโพยหวยไทยอีกครั้ง?', description: 'ทุกคนจะเพิ่มและลบโพยได้ตามปกติ', confirmLabel: 'เปิดรับโพย' })
  if (!ok) return
  draw.value.closed = closing
  save()
}

const resetDraw = async () => {
  const ok = await confirm({
    title: 'เริ่มงวดหวยไทยใหม่?',
    description: 'งวดปัจจุบันจะถูกเก็บไว้ในเมนู "ประวัติงวด" แล้วล้างโพย รายการตัดส่ง และผลรางวัล (การตั้งค่าอัตราจ่ายยังอยู่)',
    confirmLabel: 'เริ่มงวดใหม่',
    danger: true
  })
  if (!ok) return
  Object.assign(draw.value, initialThaiDraw(draw.value.settings))
  save(undefined, true)
}
</script>
