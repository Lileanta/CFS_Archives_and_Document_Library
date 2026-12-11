<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ value?: number | string }>(), { value: 0 })

const num = computed(() => {
  const n = Number(props.value)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
})

const text = computed(() => num.value.toFixed(2))
const high = computed(() => num.value >= 0.5)
const bars = computed(() =>
  Array.from({ length: 10 }, (_, i) => (i + 1) / 10 <= num.value + 1e-9)
)
</script>

<template>
  <span class="poll" :class="{ 'poll--high': high }">
    <span class="poll__val">{{ text }}</span>
    <span class="poll__bars" aria-hidden="true">
      <i v-for="(on, i) in bars" :key="i" class="poll__bar" :class="{ 'is-on': on }" />
    </span>
  </span>
</template>
