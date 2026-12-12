<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { data as entries } from '../data/entries.data'
import { disciplineName } from '../lib/archive'
import featured from '../data/featured.json'

interface FeaturedPick {
  slug: string
  pin?: boolean
  note?: string
}

const picks = featured as FeaturedPick[]

function meta(entry: (typeof entries)[number]) {
  const parts = [entry.kind, entry.tier].filter(Boolean)
  if (!parts.length) parts.push(disciplineName(entry.discipline))
  if (entry.cmcRequire > 0) parts.push(`CMC ${entry.cmcRequire.toFixed(2)}`)
  return parts.join(' · ')
}

const items = computed(() =>
  picks.flatMap((pick) => {
    const entry = entries.find((e) => e.slug === pick.slug)
    return entry ? [{ ...pick, entry }] : []
  })
)
</script>

<template>
  <section v-if="items.length" class="featured" aria-labelledby="featured-title">
    <header class="featured__head">
      <div>
        <p class="featured__kicker">RECOMMENDED / 先读这些</p>
        <h2 id="featured-title" class="featured__title">推荐阅读</h2>
      </div>
      <p class="featured__lead">不知道从哪读起？这几篇是档室的入口。</p>
    </header>

    <div class="featured__grid">
      <a
        v-for="(item, i) in items"
        :key="item.slug"
        class="featured__card"
        :class="{ 'is-pinned': item.pin }"
        :href="withBase(item.entry.url)"
      >
        <span class="featured__top">
          <span class="featured__index">{{ String(i + 1).padStart(2, '0') }}</span>
          <span v-if="item.pin" class="featured__pin">置顶</span>
          <span class="featured__arrow" aria-hidden="true">→</span>
        </span>
        <span class="featured__code">{{ item.entry.code }}</span>
        <strong class="featured__name">{{ item.entry.title }}</strong>
        <span v-if="item.note" class="featured__note">{{ item.note }}</span>
        <span class="featured__meta">
          {{ meta(item.entry) }}
        </span>
      </a>
    </div>
  </section>
</template>
