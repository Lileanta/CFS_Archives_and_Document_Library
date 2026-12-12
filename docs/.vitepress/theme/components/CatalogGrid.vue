<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { data as entries, type ArchiveEntry } from '../data/entries.data'
import { DISCIPLINES, SOURCES, disciplineName, sourceName, statusLabel } from '../lib/archive'

interface Cell {
  count: number
  items: ArchiveEntry[]
}

const cells = computed(() => {
  const map = new Map<string, Cell>()
  for (const e of entries) {
    const key = `${e.discipline}|${e.source}`
    const cur = map.get(key)
    if (cur) {
      cur.count += 1
      cur.items.push(e)
    } else {
      map.set(key, { count: 1, items: [e] })
    }
  }
  return map
})

/** 只铺有内容的行列：语料还小的时候，10×10 的空格子没有信息量 */
const rows = computed(() => DISCIPLINES.filter((d) => entries.some((e) => e.discipline === d.code)))
const cols = computed(() => SOURCES.filter((s) => entries.some((e) => e.source === s.code)))

const emptyDisciplines = computed(() =>
  DISCIPLINES.filter((d) => !rows.value.includes(d)).map((d) => `${d.code} ${d.name}`)
)

function cell(disc: string, src: string) {
  return cells.value.get(`${disc}|${src}`)
}

const active = ref<{ discipline: string; source: string } | null>(null)
const activeCell = computed(() => {
  if (!active.value) return null
  return cells.value.get(`${active.value.discipline}|${active.value.source}`) ?? null
})
const activeDiscipline = computed(() =>
  active.value ? disciplineName(active.value.discipline) : ''
)
const activeSource = computed(() => (active.value ? sourceName(active.value.source) : ''))

const closeBtn = ref<HTMLButtonElement | null>(null)
let trigger: HTMLElement | null = null
let panelOpen = false

function openCell(discipline: string, source: string, event: MouseEvent) {
  trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  active.value = { discipline, source }
  panelOpen = true
  document.documentElement.dataset.catalog = 'open'
  document.querySelector('.vault')?.setAttribute('inert', '')
  nextTick(() => closeBtn.value?.focus())
}

function close() {
  if (!panelOpen) return
  panelOpen = false
  active.value = null
  document.documentElement.removeAttribute('data-catalog')
  document.querySelector('.vault')?.removeAttribute('inert')
  nextTick(() => trigger?.focus())
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && panelOpen) {
    e.preventDefault()
    close()
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  document.documentElement.removeAttribute('data-catalog')
  document.querySelector('.vault')?.removeAttribute('inert')
})
</script>

<template>
  <div class="catalog-wrap">
    <table class="catalog">
      <thead>
        <tr>
          <th class="is-corner">学科 \ 来源</th>
          <th v-for="s in cols" :key="s.code" :title="`${s.name} · ${s.note}`">{{ s.code }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="d in rows" :key="d.code">
          <th :title="d.name">
            {{ d.code }}<span>{{ d.name }}</span>
          </th>
          <td v-for="s in cols" :key="s.code">
            <template v-if="cell(d.code, s.code)">
              <a
                v-if="cell(d.code, s.code)!.count === 1"
                :href="withBase(cell(d.code, s.code)!.items[0].url)"
                :title="`${disciplineName(d.code)} · ${sourceName(s.code)} · 调阅本条目`"
                >{{ cell(d.code, s.code)!.count }}</a
              >
              <button
                v-else
                class="cell-on"
                type="button"
                :title="`${disciplineName(d.code)} · ${sourceName(s.code)} · ${cell(d.code, s.code)!.count} 篇，展开清单`"
                :aria-label="`${disciplineName(d.code)} · ${sourceName(s.code)}，${cell(d.code, s.code)!.count} 篇，展开清单`"
                aria-haspopup="dialog"
                @click="openCell(d.code, s.code, $event)"
              >
                {{ cell(d.code, s.code)!.count }}
              </button>
            </template>
            <template v-else>·</template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="catalog-legend">
    <span><i class="is-on" /> 在册（数字为条目数，单击调阅；多篇展开清单）</span>
    <span><i class="is-off" /> 未收录</span>
    <span>纵轴 学科码 · 横轴 来源码</span>
  </div>
  <p v-if="emptyDisciplines.length" class="catalog-empty">
    尚无来稿的学科：{{ emptyDisciplines.join('、') }}
  </p>

  <Teleport to="body">
    <div v-if="activeCell && active" class="catalog-cell" @click.self="close">
      <section
        class="catalog-cell__panel"
        role="dialog"
        aria-modal="true"
        :aria-label="`${activeDiscipline} · ${activeSource}，${activeCell.count} 条`"
      >
        <header class="catalog-cell__head">
          <div>
            <p class="catalog-cell__kicker">档室索引 · 交叉点</p>
            <h2 class="catalog-cell__title">
              {{ active.discipline }} {{ activeDiscipline }}
              <span>·</span>
              {{ active.source }} {{ activeSource }}
            </h2>
          </div>
          <div class="catalog-cell__aside">
            <span class="catalog-cell__count">{{ activeCell.count }} 条</span>
            <button
              ref="closeBtn"
              class="catalog-cell__close"
              type="button"
              aria-label="关闭交叉点清单"
              @click="close"
            >
              ×
            </button>
          </div>
        </header>
        <ul class="catalog-cell__list">
          <li v-for="e in activeCell.items" :key="e.url">
            <a class="catalog-cell__entry" :href="withBase(e.url)">
              <span class="catalog-cell__code">{{ e.code }}</span>
              <strong>{{ e.title }}</strong>
              <span class="catalog-cell__meta">
                {{ e.kind }} · {{ e.tier }} · {{ e.authored }} · {{ statusLabel(e.status) }}
              </span>
            </a>
          </li>
        </ul>
      </section>
    </div>
  </Teleport>
</template>
