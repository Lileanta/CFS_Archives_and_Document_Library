<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import {
  clearReadingHistory,
  formatReadingTime,
  getReadingHistory,
  type ReadingEntry,
} from '../lib/reading'

const history = ref<ReadingEntry[]>([])
const expanded = ref(false)

const last = computed(() => history.value[0] ?? null)
const recent = computed(() =>
  expanded.value ? history.value.slice(1) : history.value.slice(1, 6)
)
const hasMore = computed(() => history.value.length > 7)

onMounted(() => {
  history.value = getReadingHistory()
})

function percent(entry: ReadingEntry) {
  return Math.round(entry.progress * 100)
}

function hrefFor(entry: ReadingEntry) {
  const base = withBase(entry.url)
  return entry.progress > 0.02 && entry.progress < 0.98 ? `${base}?resume=1` : base
}

function clear() {
  if (typeof window === 'undefined') return
  if (!window.confirm('清除当前浏览器的阅读足迹？')) return
  clearReadingHistory()
  history.value = []
}
</script>

<template>
  <section v-if="history.length" class="reading-trail" aria-label="阅读足迹" data-pagefind-ignore>
    <header class="reading-trail__head">
      <div>
        <p class="reading-trail__eyebrow">READING TRAIL · 仅保存在本浏览器</p>
        <h2>阅读足迹</h2>
      </div>
      <button class="reading-trail__clear" type="button" @click="clear">清除足迹</button>
    </header>

    <a v-if="last" class="reading-trail__last" :href="hrefFor(last)">
      <span class="reading-trail__last-label">
        {{ last.progress > 0.02 && last.progress < 0.98 ? '继续上次阅读' : '上次阅读' }}
      </span>
      <strong>{{ last.title }}</strong>
      <span class="reading-trail__last-meta">
        {{ last.discipline }} · {{ last.source }} · 已读 {{ percent(last) }}%
      </span>
      <span class="reading-trail__progress" aria-hidden="true">
        <i :style="{ width: `${percent(last)}%` }" />
      </span>
    </a>

    <div v-if="recent.length" class="reading-trail__recent">
      <p class="reading-trail__recent-label">最近读过</p>
      <ol class="reading-trail__list">
        <li v-for="entry in recent" :key="entry.url">
          <a class="reading-trail__row" :href="hrefFor(entry)">
            <span class="reading-trail__row-title">{{ entry.title }}</span>
            <span class="reading-trail__row-meta">
              {{ entry.code }} · {{ formatReadingTime(entry.lastReadAt) }} · {{ percent(entry) }}%
            </span>
          </a>
        </li>
      </ol>
      <button
        v-if="hasMore"
        class="reading-trail__more"
        type="button"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ expanded ? '收起' : `查看全部 ${history.length} 条` }}
      </button>
    </div>

    <p class="reading-trail__note">
      阅读足迹只保存在当前浏览器；换设备或清除站点数据后不会保留。
    </p>
  </section>
</template>

<style scoped>
.reading-trail {
  margin: 34px 0 0;
  padding-top: 22px;
  border-top: 1px solid var(--line);
}

.reading-trail__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 14px;
}

.reading-trail__eyebrow {
  margin: 0 0 8px;
  font: 500 9.5px/1.3 var(--mono);
  letter-spacing: 0.18em;
  color: var(--ink-3);
}

.reading-trail h2 {
  margin: 0;
  font: 600 22px/1.2 var(--serif);
  letter-spacing: var(--ls-title);
  color: var(--ink);
}

.reading-trail__clear {
  flex: none;
  padding: 6px 0;
  border: 0;
  border-bottom: 1px solid transparent;
  background: transparent;
  color: var(--ink-3);
  font: 500 10px/1 var(--mono);
  letter-spacing: 0.08em;
  cursor: pointer;
}

.reading-trail__clear:hover,
.reading-trail__clear:focus-visible {
  color: var(--brand-ink);
  border-bottom-color: var(--brand-edge);
  outline: none;
}

.reading-trail__last {
  display: block;
  padding: 16px 18px 15px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: inherit;
  text-decoration: none;
  transition: border-color 0.18s ease, background-color 0.18s ease;
}

.reading-trail__last:hover,
.reading-trail__last:focus-visible {
  border-color: var(--brand-edge);
  background: var(--brand-wash);
  outline: none;
}

.reading-trail__last-label,
.reading-trail__recent-label {
  display: block;
  margin-bottom: 8px;
  font: 500 9.5px/1.3 var(--mono);
  letter-spacing: 0.16em;
  color: var(--brand-ink);
}

.reading-trail__last strong {
  display: block;
  font: 600 clamp(17px, 2vw, 20px) / 1.45 var(--serif);
  letter-spacing: 0.03em;
}

.reading-trail__last-meta {
  display: block;
  margin-top: 7px;
  font: 400 10.5px/1.5 var(--mono);
  letter-spacing: 0.03em;
  color: var(--ink-3);
}

.reading-trail__progress {
  display: block;
  height: 2px;
  margin-top: 13px;
  background: var(--line-2);
  overflow: hidden;
}

.reading-trail__progress i {
  display: block;
  height: 100%;
  background: var(--brand-edge);
}

.reading-trail__recent {
  margin-top: 20px;
}

.reading-trail__list {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--line-2);
}

.reading-trail__list li {
  border-bottom: 1px solid var(--line-2);
}

.reading-trail__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  padding: 10px 2px;
  color: inherit;
  text-decoration: none;
}

.reading-trail__row:hover {
  background: var(--brand-wash);
}

.reading-trail__row-title {
  min-width: 0;
  font: 400 14px/1.6 var(--serif);
  color: var(--ink);
}

.reading-trail__row-meta {
  flex: none;
  font: 400 10px/1.5 var(--mono);
  letter-spacing: 0.02em;
  color: var(--ink-3);
  text-align: right;
}

.reading-trail__more {
  margin: 10px 0 0;
  padding: 5px 0;
  border: 0;
  border-bottom: 1px solid transparent;
  background: transparent;
  color: var(--ink-3);
  font: 500 10px/1 var(--mono);
  letter-spacing: 0.06em;
  cursor: pointer;
}

.reading-trail__more:hover,
.reading-trail__more:focus-visible {
  color: var(--brand-ink);
  border-bottom-color: var(--brand-edge);
  outline: none;
}

.reading-trail__note {
  margin: 12px 0 0;
  font: 400 10px/1.6 var(--mono);
  color: var(--ink-3);
}

@media (max-width: 720px) {
  .reading-trail {
    margin-top: 28px;
    padding-top: 18px;
  }
  .reading-trail h2 {
    font-size: 20px;
  }
  .reading-trail__last {
    padding: 14px 14px 13px;
  }
  .reading-trail__row {
    display: block;
    padding: 10px 0;
  }
  .reading-trail__row-meta {
    display: block;
    margin-top: 4px;
    text-align: left;
  }
}

@media print {
  .reading-trail {
    display: none;
  }
}
</style>
