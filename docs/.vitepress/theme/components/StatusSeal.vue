<script setup lang="ts">
import { computed } from 'vue'
import { statusKey, statusLabel } from '../lib/archive'

const props = withDefaults(
  defineProps<{ status?: string; variant?: 'band' | 'plain' }>(),
  { status: '静默', variant: 'plain' }
)

const key = computed(() => statusKey(props.status))
const label = computed(() => statusLabel(props.status))
</script>

<template>
  <span class="seal" :class="[`seal--${key}`, variant === 'band' && 'seal--band']">
    <i class="seal__dot" />
    <span>{{ label }}</span>
  </span>
</template>
