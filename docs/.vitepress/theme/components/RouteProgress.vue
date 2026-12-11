<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vitepress'

/**
 * 连接条：页面切换时在顶端亮一条 2px 进度线。
 * 站点是 SPA，实际加载几乎瞬时，这里给一个最短展示时长（约 360ms），
 * 目的是维持「这是一次链接跳转」的感知，而不是伪装成慢加载。
 */
const router = useRouter()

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
  router.onBeforeRouteChange = () => {
    start()
  }
  router.onAfterRouteChange = () => {
    finish()
  }
})

onBeforeUnmount(() => {
  window.clearTimeout(rampTimer)
  window.clearTimeout(finishTimer)
  window.clearTimeout(hideTimer)
  delete router.onBeforeRouteChange
  delete router.onAfterRouteChange
})
</script>

<template>
  <div class="routebar" :class="{ 'is-active': active }" aria-hidden="true">
    <i :style="{ transform: `scaleX(${p})` }" />
  </div>
</template>
