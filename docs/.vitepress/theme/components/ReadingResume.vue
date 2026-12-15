<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'
import {
  recordReading,
  saveReadingProgress,
  type ReadingEntry,
} from '../lib/reading'

const props = withDefaults(defineProps<{ locked?: boolean }>(), { locked: false })
const { frontmatter, page, site } = useData()

function pageUrl() {
  const pageUrlValue = page.value.url
  if (pageUrlValue) return pageUrlValue
  // 自定义 layout 里 page.url 在部分路由下为空；用当前 pathname 去掉站点 base 后兜底。
  if (typeof window === 'undefined') return ''
  const base = String(site.value.base ?? '/').replace(/\/$/, '')
  let pathname = window.location.pathname
  if (base && pathname.startsWith(base)) pathname = pathname.slice(base.length)
  if (!pathname.startsWith('/')) pathname = `/${pathname}`
  return pathname
}

const url = computed(() => pageUrl())
const entry = ref<ReadingEntry | null>(null)
const visible = ref(false)
const recorded = ref(false)
let entryUrl = ''
let saveTimer = 0

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
}

function maxScroll() {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
}

function currentProgress() {
  const max = maxScroll()
  if (max <= 4) return 1
  return Math.max(0, Math.min(1, window.scrollY / max))
}

function cleanResumeQuery() {
  const current = new URL(window.location.href)
  if (!current.searchParams.has('resume')) return
  current.searchParams.delete('resume')
  window.history.replaceState(
    window.history.state,
    '',
    `${current.pathname}${current.search}${current.hash}`
  )
}

function resumeToEntry() {
  if (!entry.value) return
  const progress = entry.value.progress
  const behavior: ScrollBehavior = reducedMotion() ? 'auto' : 'smooth'
  window.scrollTo({ top: Math.round(progress * maxScroll()), behavior })
  visible.value = false
}

function autoResume() {
  if (!entry.value) return
  const params = new URLSearchParams(window.location.search)
  if (params.get('resume') !== '1') return
  const progress = entry.value.progress
  if (progress <= 0.02 || progress >= 0.98) {
    cleanResumeQuery()
    return
  }
  visible.value = false
  cleanResumeQuery()
  nextTick(() => {
    requestAnimationFrame(() => {
      resumeToEntry()
    })
  })
}

function record() {
  if (recorded.value || props.locked) return
  recorded.value = true
  entryUrl = url.value
  entry.value = recordReading({
    url: entryUrl,
    title: String(frontmatter.value.title ?? ''),
    code: String(frontmatter.value.code ?? ''),
    discipline: String(frontmatter.value.discipline ?? ''),
    source: String(frontmatter.value.source ?? ''),
  })

  if (entry.value && maxScroll() <= 4) {
    entry.value = saveReadingProgress(entryUrl, 1) ?? entry.value
  }

  if (!entry.value) return
  visible.value = entry.value.progress > 0.03 && entry.value.progress < 0.97
  autoResume()
}

function saveNow() {
  if (!recorded.value || !entryUrl) return
  const next = saveReadingProgress(entryUrl, currentProgress())
  if (next) entry.value = next
}

function onScroll() {
  if (!recorded.value) return
  if (visible.value && window.scrollY > 80) visible.value = false
  if (saveTimer) return
  saveTimer = window.setTimeout(() => {
    saveTimer = 0
    const progress = currentProgress()
    if (!entry.value || Math.abs(progress - entry.value.progress) < 0.004) return
    const next = saveReadingProgress(entryUrl, progress)
    if (!next) return
    entry.value = next
    if (progress >= 0.97 || progress <= 0.02) visible.value = false
  }, 180)
}

function resume() {
  resumeToEntry()
  cleanResumeQuery()
}

function restart() {
  const behavior: ScrollBehavior = reducedMotion() ? 'auto' : 'smooth'
  window.scrollTo({ top: 0, behavior })
  const next = saveReadingProgress(entryUrl, 0)
  if (next) entry.value = next
  visible.value = false
  cleanResumeQuery()
}

watch(
  () => props.locked,
  (locked) => {
    if (!locked) record()
  }
)

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('pagehide', saveNow)
  if (!props.locked) record()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('pagehide', saveNow)
  if (saveTimer) window.clearTimeout(saveTimer)
  saveNow()
})
</script>

<template>
  <div
    v-if="visible && entry"
    class="reading-resume"
    role="status"
    data-pagefind-ignore
  >
    <div class="reading-resume__copy">
      <span class="reading-resume__label">上次读到 {{ Math.round(entry.progress * 100) }}%</span>
      <span class="reading-resume__hint">继续上次的位置，或从头开始</span>
    </div>
    <div class="reading-resume__actions">
      <button class="reading-resume__btn is-primary" type="button" @click="resume">
        继续阅读
      </button>
      <button class="reading-resume__btn" type="button" @click="restart">
        从头
      </button>
    </div>
  </div>
</template>

<style scoped>
.reading-resume {
  position: fixed;
  left: 50%;
  bottom: 20px;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 22px;
  width: min(540px, calc(100vw - 32px));
  padding: 11px 14px 11px 16px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow-2);
  transform: translateX(-50%);
}

.reading-resume__copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.reading-resume__label {
  font: 500 10px/1.3 var(--mono);
  letter-spacing: 0.1em;
  color: var(--brand-ink);
}

.reading-resume__hint {
  font: 400 10px/1.4 var(--mono);
  color: var(--ink-3);
}

.reading-resume__actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
}

.reading-resume__btn {
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink-2);
  font: 500 10px/1 var(--mono);
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease;
}

.reading-resume__btn:hover,
.reading-resume__btn:focus-visible {
  border-color: var(--brand-edge);
  color: var(--brand-ink);
  outline: none;
}

.reading-resume__btn.is-primary {
  border-color: var(--brand);
  background: var(--brand);
  color: #fff;
}

.reading-resume__btn.is-primary:hover,
.reading-resume__btn.is-primary:focus-visible {
  border-color: color-mix(in srgb, var(--brand) 82%, #000);
  background: color-mix(in srgb, var(--brand) 82%, #000);
  color: #fff;
}

@media (max-width: 640px) {
  .reading-resume {
    left: 12px;
    right: 12px;
    bottom: 12px;
    width: auto;
    transform: none;
    gap: 10px;
    padding: 10px 12px;
    flex-wrap: wrap;
  }
  .reading-resume__actions {
    margin-left: auto;
  }
}

@media print {
  .reading-resume {
    display: none;
  }
}
</style>
