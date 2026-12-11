<script setup lang="ts">
import { useData, Content } from 'vitepress'
import Signet from '../components/Signet.vue'
import { data as entries } from '../data/entries.data'

const { frontmatter } = useData()
</script>

<template>
  <div class="terminal">
    <header class="term-hero">
      <!-- 表意构型：斜横梁纹章作水印，不进入任何档案正文 -->
      <Signet class="term-hero__mark" variant="seal" :size="150" title="中启星签牌" />
      <div class="term-hero__kicker">公开查阅终端 · 中启星对外档室</div>
      <h1>{{ frontmatter.title }}</h1>
      <dl class="term-hero__meta">
        <div class="is-wide">
          <dt>档室编号</dt>
          <dd>{{ frontmatter.code }}</dd>
        </div>
        <div>
          <dt>编纂</dt>
          <dd>{{ frontmatter.editor }}</dd>
        </div>
        <div>
          <dt>在册条目</dt>
          <dd>{{ String(entries.length).padStart(2, '0') }}</dd>
        </div>
        <div>
          <dt>传播协议</dt>
          <dd>《对外信息免费传播协议》</dd>
        </div>
      </dl>
    </header>

    <Content />
  </div>
</template>
