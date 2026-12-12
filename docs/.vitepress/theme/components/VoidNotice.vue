<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 调阅受限提示
 * 指向未开放档号的行内引用（.xref--void）被点开时，弹一个假拦截：
 * 权限不足，或该文档正在勘误审核。档案本身照旧不存在——这是档室的说法。
 */

const shown = ref(false)
const code = ref('')
const pos = ref({ x: 0, y: 0 })
const caret = ref(0)
const placement = ref<'below' | 'above'>('below')
const box = ref<HTMLElement | null>(null)

let current: HTMLElement | null = null
let anchor = { left: 0, right: 0, top: 0, bottom: 0 }

async function show(el: HTMLElement) {
  current = el
  code.value = el.dataset.void || ''
  const r = el.getBoundingClientRect()
  anchor = { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
  shown.value = true
  await nextTick()
  place()
}

function place() {
  const el = box.value
  if (!el) return
  const w = el.offsetWidth
  const h = el.offsetHeight
  const cx = (anchor.left + anchor.right) / 2
  let x = cx - w / 2
  x = Math.max(12, Math.min(x, window.innerWidth - w - 12))

  const below = anchor.bottom + 10
  const fits = below + h <= window.innerHeight - 12
  const y = fits ? below : Math.max(12, anchor.top - h - 10)

  pos.value = { x, y }
  placement.value = fits ? 'below' : 'above'
  caret.value = Math.max(14, Math.min(cx - x, w - 14))
}

function close() {
  shown.value = false
  current = null
}

function onClick(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  const hit = target?.closest?.('.xref--void, .ref--void[data-void]') as HTMLElement | null
  if (hit) {
    e.preventDefault()
    if (current === hit) close()
    else show(hit)
    return
  }
  if (box.value && target && box.value.contains(target)) return
  close()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    close()
    return
  }
  if (e.key === 'Enter' || e.key === ' ') {
    const el = document.activeElement as HTMLElement | null
    if (el?.classList?.contains('xref--void') || el?.classList?.contains('ref--void')) {
      e.preventDefault()
      if (current === el) close()
      else show(el)
    }
  }
}

onMounted(() => {
  document.addEventListener('click', onClick)
  document.addEventListener('keydown', onKey)
  window.addEventListener('scroll', close, true)
  window.addEventListener('resize', close)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onClick)
  document.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', close, true)
  window.removeEventListener('resize', close)
})
</script>

<template>
  <Transition name="tip">
    <aside
      v-if="shown"
      ref="box"
      class="void-tip"
      role="dialog"
      :style="{ left: `${pos.x}px`, top: `${pos.y}px` }"
    >
      <span
        class="void-tip__caret"
        :class="placement === 'below' ? 'is-up' : 'is-down'"
        :style="{ left: `${caret}px` }"
        aria-hidden="true"
      />
      <div class="void-tip__head">
        <span class="void-tip__label">调阅受阻</span>
        <span class="void-tip__title">档位未开放</span>
        <button class="void-tip__close" type="button" aria-label="关闭" @click="close">×</button>
      </div>
      <p class="void-tip__body">
        您的权限不够，或此文档正在进行勘误审核。档室不予说明具体属于哪一种。
      </p>
      <p class="void-tip__code">{{ code }}</p>
      <p class="void-tip__note">本次尝试已记录，已通报恒星级·对外档室。</p>
      <p class="void-tip__migrate">中启星档案正在搬迁，文档缺失正常，后续会逐渐补充。</p>
    </aside>
  </Transition>
</template>
