<script setup lang="ts">
import { onMounted, ref } from 'vue'

/**
 * 档室照明开关 · 日间 / 夜间
 * 状态写入 <html data-theme>，并持久化到 localStorage。
 * 首屏属性由 index.html 内联脚本先行设定，避免闪白。
 */
type Mode = 'light' | 'dark'

const mode = ref<Mode>('light')

function apply(next: Mode) {
  mode.value = next
  document.documentElement.dataset.theme = next
  try {
    localStorage.setItem('cfs-theme', next)
  } catch {
    /* 隐私模式下忽略 */
  }
}

onMounted(() => {
  let saved: string | null = null
  try {
    saved = localStorage.getItem('cfs-theme')
  } catch {
    saved = null
  }
  const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches
  mode.value = saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light'
  document.documentElement.dataset.theme = mode.value
})

const toggle = () => apply(mode.value === 'light' ? 'dark' : 'light')
</script>

<template>
  <button
    class="theme-btn"
    type="button"
    :title="mode === 'light' ? '切换至夜间照明' : '切换至日间照明'"
    aria-label="切换档室照明"
    @click="toggle"
  >
    <svg
      v-if="mode === 'light'"
      class="theme-btn__icon"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="6" cy="6" r="2.4" stroke="currentColor" stroke-width="1.2" />
      <path
        d="M6 0.6V2M6 10V11.4M0.6 6H2M10 6H11.4M2.2 2.2L3.2 3.2M8.8 8.8L9.8 9.8M9.8 2.2L8.8 3.2M3.2 8.8L2.2 9.8"
        stroke="currentColor"
        stroke-width="1.1"
        stroke-linecap="round"
      />
    </svg>
    <svg
      v-else
      class="theme-btn__icon"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M9.6 7.2A4.2 4.2 0 0 1 4.4 2.4a4.4 4.4 0 1 0 5.2 4.8Z"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linejoin="round"
      />
    </svg>
    <span class="theme-btn__label">{{ mode === 'light' ? '日间' : '夜间' }}</span>
  </button>
</template>
