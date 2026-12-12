<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import Signet from './Signet.vue'

/**
 * 开场序列 · 首页首屏（每会话一次）
 *
 * 黑屏 → 左下角点阵呼吸 + 中央加载环 +「正在连接中转节点」
 * → 淡入欢迎页（签牌 / 机构名 / 中转状态）
 * →「进入档室」淡出，露出首页与悬浮的进站必读。
 *
 * 状态由 config.mts 的内联脚本在首屏前先定：
 * html[data-boot="run"] 才显示；无 JS 时默认隐藏，正文照常可读。
 */

const stage = ref<'boot' | 'welcome'>('boot')
const leaving = ref(false)
const enterBtn = ref<HTMLButtonElement | null>(null)

let started = false
let timers: ReturnType<typeof setTimeout>[] = []

function later(fn: () => void, ms: number) {
  timers.push(setTimeout(fn, ms))
}

onMounted(() => {
  const root = document.documentElement
  if (root.dataset.boot !== 'run') return

  started = true
  root.dataset.bootMounted = '1'
  document.querySelector('.vault')?.setAttribute('inert', '')

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  later(
    () => {
      stage.value = 'welcome'
      try {
        sessionStorage.setItem('cfs-boot', 'done')
      } catch {
        /* 隐私模式：本次仍然放行 */
      }
      nextTick(() => enterBtn.value?.focus())
    },
    reduced ? 1200 : 3000
  )
})

function enter() {
  if (!started || leaving.value) return
  leaving.value = true
  later(() => {
    document.documentElement.dataset.boot = 'done'
    document.querySelector('.vault')?.removeAttribute('inert')
  }, 700)
}

onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  timers = []
  document.querySelector('.vault')?.removeAttribute('inert')
})
</script>

<template>
  <div
    class="cfs-boot"
    :class="{ 'is-welcome': stage === 'welcome', 'is-leaving': leaving }"
    role="dialog"
    aria-modal="true"
    aria-label="中启星对外档室开场"
  >
    <div class="boot__corner" aria-hidden="true">
      <div class="boot__dots">
        <i v-for="n in 60" :key="n" :style="{ '--i': n }" />
      </div>
      <span class="boot__tag">CFS / UPLINK</span>
    </div>

    <div class="boot__loading" aria-live="polite">
      <svg class="boot__spinner" viewBox="0 0 44 44" aria-hidden="true">
        <circle class="boot__spinner-track" cx="22" cy="22" r="18" />
        <circle class="boot__spinner-arc" cx="22" cy="22" r="18" />
      </svg>
      <p class="boot__label">
        正在连接中转节点
        <span class="boot__cursor" aria-hidden="true" />
      </p>
      <p class="boot__sub">HANDSHAKE · NODE 4812 / OUTRELAY</p>
    </div>

    <div
      class="boot__welcome"
      :inert="stage !== 'welcome' || leaving ? '' : undefined"
    >
      <Signet class="boot__signet" variant="formal" :size="96" title="中启星签牌" />
      <p class="boot__kicker">CENTER FIRING STAR / OUTREACH ARCHIVE</p>
      <h1 class="boot__title">中启星 · 对外档室</h1>
      <p class="boot__status"><i /> 中转链路已建立 · 临时接收终端</p>
      <p class="boot__note">恒星级 · 自动应答签牌收 · cfs.outreach.β</p>
      <button ref="enterBtn" class="boot__enter" type="button" @click="enter">
        进入档室
      </button>
    </div>

    <p class="boot__foot" aria-hidden="true">
      <span>CFS OUTREACH TERMINAL</span>
      <span>BUILD 4812 · TEMP RECEIVER</span>
    </p>
  </div>
</template>
