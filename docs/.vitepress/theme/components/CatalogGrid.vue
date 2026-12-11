<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { data as entries } from '../data/entries.data'
import { DISCIPLINES, SOURCES, disciplineName, sourceName } from '../lib/archive'

const cells = computed(() => {
  const map = new Map<string, { count: number; url: string }>()
  for (const e of entries) {
    const key = `${e.discipline}|${e.source}`
    const cur = map.get(key)
    if (cur) cur.count += 1
    else map.set(key, { count: 1, url: e.url })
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
                :href="withBase(cell(d.code, s.code)!.url)"
                :title="`${disciplineName(d.code)} · ${sourceName(s.code)}`"
                >{{ cell(d.code, s.code)!.count }}</a
              >
              <span v-else class="cell-on">{{ cell(d.code, s.code)!.count }}</span>
            </template>
            <template v-else>·</template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="catalog-legend">
    <span><i class="is-on" /> 在册（数字为条目数，单击直接调阅）</span>
    <span><i class="is-off" /> 未收录</span>
    <span>纵轴 学科码 · 横轴 来源码</span>
  </div>
  <p v-if="emptyDisciplines.length" class="catalog-empty">
    尚无来稿的学科：{{ emptyDisciplines.join('、') }}
  </p>
</template>
