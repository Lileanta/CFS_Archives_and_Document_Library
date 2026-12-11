<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase, Content } from 'vitepress'
import FileHeader from '../components/FileHeader.vue'
import DispositionRecord from '../components/DispositionRecord.vue'
import { disciplineName, sourceName } from '../lib/archive'

const { frontmatter } = useData()

const polluted = computed(() => Number(frontmatter.value.pollution ?? 0) >= 0.5)
const indent = computed(() => frontmatter.value.indent === true)
</script>

<template>
  <article class="file" :data-taint="polluted ? 'high' : 'none'" data-pagefind-body>
    <nav class="crumb" data-pagefind-ignore>
      <a :href="withBase('/')">对外档室</a>
      <span class="crumb__sep">/</span>
      <span>{{ frontmatter.discipline }} · {{ disciplineName(frontmatter.discipline) }}</span>
      <span class="crumb__sep">/</span>
      <span>{{ sourceName(frontmatter.source) }}</span>
      <span class="crumb__sep">/</span>
      <span>{{ frontmatter.title }}</span>
    </nav>

    <FileHeader :fm="frontmatter" />

    <div class="arch-body" :class="{ 'arch-body--indent': indent }">
      <Content />
    </div>

    <DispositionRecord :fm="frontmatter" />
  </article>
</template>
