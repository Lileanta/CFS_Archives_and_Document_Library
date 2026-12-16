<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 连接条：页面切换时在顶端亮一条 2px 进度线。
 * 站点是 SPA，实际加载几乎瞬时，这里给一个最短展示时长（约 360ms），
 * 目的是维持「这是一次链接跳转」的感知，而不是伪装成慢加载。
 *
 * 路由钩子由全局 PageTransition 统一持有；本组件只消费它派发的
 * cfs-route-start / cfs-route-end 事件，避免两个组件互相覆盖钩子。
 */
const active = ref(false)
const p = ref(0)

let startedAt = 0
let rampTimer: number | undefined
let finishTimer: number | undefined
let hideTimer: number | undefined

function ramp() {
  window.clearTimeout(rampTimer)
  rampTimer = window.setTimeout(() => {
    if (!active.value) return
    p.value = Math.min(0.9, p.value + (0.9 - p.value) * 0.22)
    ramp()
  }, 90)
}

function start() {
  startedAt = Date.now()
  window.clearTimeout(finishTimer)
  window.clearTimeout(hideTimer)
  active.value = true
  p.value = 0.06
  ramp()
}

function finish() {
  const wait = Math.max(0, 360 - (Date.now() - startedAt))
  window.clearTimeout(finishTimer)
  finishTimer = window.setTimeout(() => {
    window.clearTimeout(rampTimer)
    p.value = 1
    window.clearTimeout(hideTimer)
    hideTimer = window.setTimeout(() => {
      active.value = false
      p.value = 0
    }, 240)
  }, wait)
}

onMounted(() => {
  window.addEventListener('cfs-route-start', start)
  window.addEventListener('cfs-route-end', finish)
})

onBeforeUnmount(() => {
  window.removeEventListener('cfs-route-start', start)
  window.removeEventListener('cfs-route-end', finish)
  window.clearTimeout(rampTimer)
  window.clearTimeout(finishTimer)
  window.clearTimeout(hideTimer)
})
</script>

<template>
  <div class="routebar" :class="{ 'is-active': active }" aria-hidden="true">
    <i :style="{ transform: `scaleX(${p})` }" />
  </div>
</template>
