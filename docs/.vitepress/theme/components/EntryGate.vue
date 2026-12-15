<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'

/**
 * 入站拦截层：首页的进站必读以覆盖层呈现。
 * 首屏状态由 config.mts 注入的内联脚本先定，这里只负责交互与签收。
 * 滚动到末尾后可以签收；也可以直接「已阅，跳过」。
 * 首次签收会写入 localStorage，后续登录不再弹；会话内仍写 sessionStorage 兼容旧状态。
 */

let scrollEl: HTMLElement | null = null
let btn: HTMLButtonElement | null = null
let skip: HTMLButtonElement | null = null
let hint: HTMLElement | null = null
let bar: HTMLElement | null = null
let done = false

function enable() {
  if (!btn || !btn.disabled) return
  btn.disabled = false
  btn.removeAttribute('disabled')
  if (hint) hint.textContent = '已阅毕。本次阅读已记录。'
}

function onScroll() {
  if (!scrollEl) return
  const { scrollTop, clientHeight, scrollHeight } = scrollEl
  const ratio = scrollHeight <= clientHeight ? 1 : (scrollTop + clientHeight) / scrollHeight
  if (bar) bar.style.transform = `scaleX(${Math.min(1, ratio)})`
  if (scrollTop + clientHeight >= scrollHeight - 24) enable()
}

function ack() {
  done = true
  try {
    localStorage.setItem('cfs-gate-seen', '1')
  } catch {
    /* 隐私模式：本次仍然放行，下次会再跳 */
  }
  try {
    sessionStorage.setItem('cfs-gate', 'done')
  } catch {
    /* 兼容旧状态键 */
  }
  document.documentElement.dataset.gate = 'done'
}

onMounted(() => {
  const gate = document.getElementById('cfs-gate')
  if (!gate) return

  // 内联脚本没跑到时兜底
  if (!document.documentElement.dataset.gate) {
    let seen = false
    try {
      seen =
        localStorage.getItem('cfs-gate-seen') === '1' ||
        sessionStorage.getItem('cfs-gate') === 'done'
    } catch {
      /* 存储不可用时仍按首次进入处理 */
    }
    document.documentElement.dataset.gate = seen ? 'done' : 'open'
  }
  if (document.documentElement.dataset.gate === 'done') return

  scrollEl = gate.querySelector('.gate__scroll')
  btn = gate.querySelector('[data-ack]')
  skip = gate.querySelector('[data-skip]')
  hint = gate.querySelector('[data-hint]')
  bar = gate.querySelector('[data-bar]')

  btn?.addEventListener('click', ack)
  skip?.addEventListener('click', ack)
  scrollEl?.addEventListener('scroll', onScroll, { passive: true })
  // 内容不足一屏时直接放行
  requestAnimationFrame(onScroll)
})

onBeforeUnmount(() => {
  if (done) return
  btn?.removeEventListener('click', ack)
  skip?.removeEventListener('click', ack)
  scrollEl?.removeEventListener('scroll', onScroll)
})
</script>

<template>
  <span hidden aria-hidden="true" />
</template>
