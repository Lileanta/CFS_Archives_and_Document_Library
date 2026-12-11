<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withBase } from 'vitepress'
import { data as entryData } from '../data/entries.data'
import type { ArchiveEntry } from '../data/entries.data'
import { disciplineName, sourceName } from '../lib/archive'
import StatusSeal from './StatusSeal.vue'

/**
 * 站内检索 · Pagefind
 *
 * 索引不参与 vite 构建：`npm run build` 末尾由 Pagefind 直接吃
 * docs/.vitepress/dist 的产物，生成 dist/pagefind/。这里只在客户端
 * 懒加载 pagefind.js，不引后端、不预载全文。
 *
 * 开发服务器（vitepress dev）没有索引，界面会明确说「索引未生成」，
 * 不假装能搜。要看检索请 `npm run build && npm run serve`。
 */

interface PagefindResultData {
  url: string
  excerpt: string
  meta?: { title?: string }
}

interface Hit {
  url: string
  title: string
  excerpt: string
  entry?: ArchiveEntry
}

const entries = entryData as ArchiveEntry[]
const entryByUrl = new Map(entries.map((entry) => [entry.url, entry]))
const quick: string[] = entries.slice(0, 4).map((entry) => entry.title)

const open = ref(false)
const query = ref('')
const hits = ref<Hit[]>([])
const total = ref(0)
const elapsed = ref(0)
const active = ref(0)
const status = ref<'idle' | 'loading' | 'ready' | 'empty' | 'unavailable'>('idle')
const inputEl = ref<HTMLInputElement | null>(null)
const panelEl = ref<HTMLElement | null>(null)

let previousFocus: HTMLElement | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let seq = 0
let apiPromise: Promise<any> | null = null

/* ---------- Pagefind 懒加载 ---------- */

function loadApi(): Promise<any> {
  if (!apiPromise) {
    apiPromise = (async () => {
      const url = withBase('/pagefind/pagefind.js')
      const mod: any = await import(/* @vite-ignore */ url)
      const instance = mod?.default ?? mod
      if (typeof instance?.init === 'function') await instance.init()
      if (typeof instance?.options === 'function') await instance.options({ excerptLength: 36 })
      return instance
    })().catch((error) => {
      apiPromise = null
      throw error
    })
  }
  return apiPromise
}

function normalizeUrl(raw: string): string {
  const url = `/${String(raw || '').replace(/^\.?\//, '')}`
  return url
}

/* ---------- 检索 ---------- */

/**
 * 档号直查：档头元数据不进 Pagefind 正文（否则字段名污染摘要），
 * 粘贴完整档号或流水号时，直接在条目数据里精确匹配。
 */
function codeHits(term: string): Hit[] {
  const raw = term.trim()
  // 只接受由字母、数字、空格、连字符组成的查询，避免把中文正文当档号
  if (raw.length < 4 || !/^[A-Za-z0-9\s-]+$/.test(raw)) return []
  const compact = raw.toLowerCase().replace(/\s+/g, '')
  if (!/\d/.test(compact)) return []
  return entries
    .filter((entry) => {
      const code = entry.code.toLowerCase().replace(/\s+/g, '')
      return code.includes(compact) || entry.slug.includes(compact)
    })
    .slice(0, 8)
    .map((entry) => ({
      url: entry.url,
      title: entry.title,
      excerpt: `档号命中 · ${entry.code}`,
      entry,
    }))
}

async function run(raw: string) {
  const current = ++seq
  status.value = 'loading'
  const started = performance.now()
  const local = codeHits(raw)

  // 粘贴的是完整档号时，直接给那一条，不让索引结果混进来
  const compact = raw.trim().toLowerCase().replace(/\s+/g, '')
  const exact = local.filter(
    (hit) => hit.entry && hit.entry.code.toLowerCase().replace(/\s+/g, '') === compact
  )
  if (exact.length) {
    hits.value = exact
    total.value = exact.length
    elapsed.value = Math.round(performance.now() - started)
    active.value = 0
    status.value = 'ready'
    return
  }

  try {
    const pagefind = await loadApi()
    const result = await pagefind.search(raw)
    if (current !== seq) return

    const pageResults = (result?.results ?? []).slice(0, 20)
    const data: PagefindResultData[] = await Promise.all(
      pageResults.map((item: any) => item.data())
    )
    if (current !== seq) return

    const seen = new Set(local.map((hit) => hit.url))
    const indexed: Hit[] = data
      .map((item) => {
        const url = normalizeUrl(item.url)
        const entry = entryByUrl.get(url)
        return {
          url,
          title: entry?.title || item.meta?.title || url,
          excerpt: item.excerpt || '',
          entry,
        }
      })
      .filter((hit) => !seen.has(hit.url))

    hits.value = [...local, ...indexed]
    total.value = hits.value.length
    elapsed.value = Math.round(performance.now() - started)
    active.value = 0
    status.value = hits.value.length ? 'ready' : 'empty'
  } catch {
    if (current !== seq) return
    apiPromise = null
    // 索引不可用（常见于 dev）时，至少让档号直查继续工作
    if (local.length) {
      hits.value = local
      total.value = local.length
      elapsed.value = Math.round(performance.now() - started)
      active.value = 0
      status.value = 'ready'
      return
    }
    hits.value = []
    status.value = 'unavailable'
  }
}

watch(query, (value) => {
  if (timer) clearTimeout(timer)
  const term = value.trim()
  if (!term) {
    seq += 1
    hits.value = []
    total.value = 0
    status.value = 'idle'
    return
  }
  status.value = 'loading'
  timer = setTimeout(() => run(term), 150)
})

/* ---------- 开关 ---------- */

async function show() {
  if (open.value) return
  previousFocus = document.activeElement as HTMLElement | null
  open.value = true
  document.documentElement.classList.add('is-searching')
  await nextTick()
  inputEl.value?.focus()
  inputEl.value?.select()
}

function hide() {
  if (!open.value) return
  open.value = false
  document.documentElement.classList.remove('is-searching')
  previousFocus?.focus?.()
  previousFocus = null
}

/* ---------- 键盘 ---------- */

function move(delta: number) {
  if (!hits.value.length) return
  active.value = (active.value + delta + hits.value.length) % hits.value.length
  nextTick(() => {
    panelEl.value
      ?.querySelector<HTMLElement>('.search__item.is-active')
      ?.scrollIntoView({ block: 'nearest' })
  })
}

function goTo(index = active.value) {
  const hit = hits.value[index]
  if (!hit) return
  // 走真实链接，让 VitePress 的路由接管，和鼠标点击行为一致
  const link = panelEl.value?.querySelector<HTMLAnchorElement>(
    `.search__item.is-active a[href]`
  )
  if (link) {
    link.click()
    return
  }
  hide()
  window.location.href = withBase(hit.url)
}

function onInputKey(event: KeyboardEvent) {
  // 中文输入法确认候选词时也会派发 Enter，不能当成「打开第一条」
  if (event.isComposing) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    goTo()
  }
}

function onGlobalKey(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (open.value) hide()
    else show()
    return
  }
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    hide()
    return
  }
  if (event.key === '/' && !open.value) {
    const el = document.activeElement as HTMLElement | null
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
    event.preventDefault()
    show()
  }
}

function trapTab(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !panelEl.value) return
  const focusable = Array.from(
    panelEl.value.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])')
  ).filter((el) => el.offsetParent !== null)
  if (!focusable.length) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const current = document.activeElement as HTMLElement | null
  if (event.shiftKey && (current === first || !panelEl.value.contains(current))) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && current === last) {
    event.preventDefault()
    first.focus()
  }
}

/* ---------- 展示 ---------- */

const dims = (hit: Hit) => {
  const entry = hit.entry
  if (!entry) return ''
  return [disciplineName(entry.discipline), sourceName(entry.source), entry.kind]
    .filter(Boolean)
    .join(' · ')
}

const footer = computed(() => {
  if (status.value === 'ready') return `共 ${total.value} 条 · ${elapsed.value}ms`
  if (status.value === 'empty') return '共 0 条'
  if (status.value === 'loading') return '检索中…'
  if (status.value === 'unavailable') return '索引未生成'
  return `${entries.length} 篇在册 · 中英文均可检索`
})

onMounted(() => {
  document.addEventListener('keydown', onGlobalKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onGlobalKey)
  document.documentElement.classList.remove('is-searching')
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <button
    class="search-btn"
    type="button"
    aria-label="站内检索"
    aria-keyshortcuts="Control+K"
    title="站内检索（Ctrl / ⌘ + K）"
    @click="show"
  >
    <svg class="search-btn__icon" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <circle cx="5.2" cy="5.2" r="3.7" stroke="currentColor" stroke-width="1.2" />
      <path d="M8 8l3 3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
    </svg>
    <span class="search-btn__label">检索</span>
    <kbd class="search-btn__kbd">Ctrl K</kbd>
  </button>

  <Teleport to="body">
    <Transition name="search-fade">
      <div
        v-if="open"
        class="search"
        role="dialog"
        aria-modal="true"
        aria-label="站内检索"
        @click.self="hide"
      >
        <div ref="panelEl" class="search__panel" @keydown="trapTab">
          <div class="search__bar">
            <span class="search__kicker">站内检索 · ARCHIVE INDEX</span>
            <button class="search__close" type="button" aria-label="关闭检索" @click="hide">×</button>
          </div>

          <div class="search__field">
            <svg class="search__icon" width="14" height="14" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <circle cx="5.2" cy="5.2" r="3.7" stroke="currentColor" stroke-width="1.1" />
              <path d="M8 8l3 3" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" />
            </svg>
            <input
              ref="inputEl"
              v-model="query"
              class="search__input"
              type="search"
              placeholder="档名、档号、术语，或正文里的一句话"
              aria-label="检索词"
              autocomplete="off"
              spellcheck="false"
              @keydown="onInputKey"
            />
            <span class="search__state">{{ footer }}</span>
          </div>

          <div v-if="status === 'idle'" class="search__hints">
            <p class="search__hint-label">可从这些条目开始</p>
            <div class="search__quick">
              <button
                v-for="title in quick"
                :key="title"
                class="search__chip"
                type="button"
                @click="query = title"
              >
                {{ title }}
              </button>
            </div>
            <p class="search__note">
              检索在您的浏览器内完成：索引是构建产物的一部分，不经过任何后端。档号可直接整段粘贴。
            </p>
          </div>

          <div v-else class="search__body">
            <p v-if="status === 'unavailable'" class="search__note">
              检索索引尚未生成，或无法载入。<br />
              开发服务器（<code>dev</code>）没有构建产物，也就没有索引；请用
              <code>build</code> + <code>serve</code> 预览，或直接访问已构建的站点。
            </p>
            <p v-else-if="status === 'empty'" class="search__note">
              本档室没有匹配的档案。<br />
              换一个词试试；被引用但未落章的档号只会出现在正文里，不在索引中。
            </p>
            <p v-else-if="!hits.length" class="search__note">正在检索索引…</p>
            <ul v-else class="search__list" role="listbox" aria-label="检索结果">
              <li
                v-for="(hit, index) in hits"
                :key="hit.url"
                class="search__item"
                :class="{ 'is-active': index === active }"
                role="option"
                :aria-selected="index === active"
                @mouseenter="active = index"
              >
                <a class="search__link" :href="withBase(hit.url)" @click="hide">
                  <span class="search__meta">
                    <span class="search__code">{{ hit.entry?.code || hit.url }}</span>
                    <span class="search__dims">{{ dims(hit) }}</span>
                    <StatusSeal
                      v-if="hit.entry"
                      class="search__seal"
                      :status="hit.entry.statusLabel"
                    />
                  </span>
                  <span class="search__title">{{ hit.title }}</span>
                  <span
                    v-if="hit.excerpt"
                    class="search__excerpt"
                    v-html="hit.excerpt"
                  />
                  <span v-else class="search__excerpt is-plain">（标题或档号命中）</span>
                </a>
              </li>
            </ul>
          </div>

          <div class="search__foot">
            <span>索引由 Pagefind 构建，检索在本机完成</span>
            <span class="search__keys">
              <kbd>↑</kbd><kbd>↓</kbd> 选择 · <kbd>↵</kbd> 调阅 · <kbd>Esc</kbd> 关闭
            </span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
