<template>
  <template v-for="lottery in shown" :key="lottery">
    <UAlert
      v-if="useDrawStatus(lottery).value.error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="`${LOTTERY_LABELS[lottery]}: ${useDrawStatus(lottery).value.message}`"
      role="alert"
    />
  </template>
</template>

<script setup lang="ts">
import { LOTTERIES, LOTTERY_LABELS, type Lottery } from '#shared/lotto/lottery'

const props = defineProps<{ lottery?: Lottery }>()
const shown = computed(() => (props.lottery ? [props.lottery] : [...LOTTERIES]))
</script>
