<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { data as entries } from '../data/entries.data'
import StatusSeal from './StatusSeal.vue'
import { formatTime, disciplineName } from '../lib/archive'

const props = withDefaults(defineProps<{ take?: number }>(), { take: 10 })

const rows = computed(() =>
  entries.filter((e) => e.status !== 'submitted').slice(0, props.take)
)
</script>

<template>
  <div class="recent">
    <p v-if="!rows.length" class="recent-empty">本档室尚无已落章条目。</p>
    <a v-for="e in rows" :key="e.url" class="recent__row" :href="withBase(e.url)">
      <span class="recent__code">{{ e.discipline }}·{{ e.source }}</span>
      <span class="recent__title">
        {{ e.title }}
        <span v-if="e.kind || e.tier" class="recent__sub">
          {{ [e.kind, e.tier].filter(Boolean).join(' · ') }}
        </span>
      </span>
      <span class="recent__time">{{ formatTime(e.authored) }}</span>
      <span class="recent__seal"><StatusSeal :status="e.status" /></span>
    </a>
  </div>
</template>
