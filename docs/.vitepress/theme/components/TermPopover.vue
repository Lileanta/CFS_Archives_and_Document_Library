<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import glossary from '../data/glossary.json'
import { disciplineName } from '../lib/archive'

type Entry = (typeof glossary.terms)[number]

const byKey = new Map<string, Entry>(glossary.terms.map((t) => [t.k, t]))

const active = ref<Entry | null>(null)
const pos = ref({ x: 0, y: 0 })
const caret = ref(0)
const placement = ref<'below' | 'above'>('below')
const box = ref<HTMLElement | null>(null)
let current: HTMLElement | null = null
let anchor = { left: 0, right: 0, top: 0, bottom: 0 }

async function open(el: HTMLElement) {
  const key = el.dataset.t
  const entry = key ? byKey.get(key) : undefined
  if (!entry) return
  current = el
  active.value = entry
  const r = el.getBoundingClientRect()
  anchor = { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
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
  const fitsBelow = below + h <= window.innerHeight - 12
  const y = fitsBelow ? below : Math.max(12, anchor.top - h - 10)

  pos.value = { x, y }
  placement.value = fitsBelow ? 'below' : 'above'
  caret.value = Math.max(14, Math.min(cx - x, w - 14))
}

function close() {
  active.value = null
  current = null
}

function onClick(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  const term = target?.closest?.('.term') as HTMLElement | null
  if (term) {
    e.preventDefault()
    if (current === term) close()
    else open(term)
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
    if (el?.classList?.contains('term')) {
      e.preventDefault()
      if (current === el) close()
      else open(el)
    }
  }
}

const onReflow = () => {
  if (active.value) close()
}

onMounted(() => {
  document.addEventListener('click', onClick)
  document.addEventListener('keydown', onKey)
  window.addEventListener('scroll', onReflow, true)
  window.addEventListener('resize', onReflow)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onClick)
  document.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', onReflow, true)
  window.removeEventListener('resize', onReflow)
})
</script>

<template>
  <Transition name="tip">
    <aside
      v-if="active"
      ref="box"
      class="term-tip"
      role="dialog"
      :style="{ left: `${pos.x}px`, top: `${pos.y}px` }"
    >
      <span
        class="term-tip__caret"
        :class="placement === 'below' ? 'is-up' : 'is-down'"
        :style="{ left: `${caret}px` }"
        aria-hidden="true"
      />
      <div class="term-tip__head">
        <span class="term-tip__label">术语</span>
        <span class="term-tip__term">{{ active.term }}</span>
        <span v-if="active.discipline" class="term-tip__disc">
          {{ active.discipline }} · {{ disciplineName(active.discipline) }}
        </span>
        <button class="term-tip__close" type="button" aria-label="关闭释义" @click="close">×</button>
      </div>

      <p class="term-tip__body">{{ active.summary }}</p>

      <a v-if="active.link" class="term-tip__link" :href="withBase(active.link)">
        <span class="term-tip__more">更多信息 · 查阅条目 ↗</span>
        <span class="term-tip__code">{{ active.code }}</span>
      </a>
      <p v-else class="term-tip__none">
        档内暂无该术语的独立条目。<br />
        中启星档案正在搬迁，文档缺失正常，后续会逐渐补充。
      </p>
    </aside>
  </Transition>
</template>
