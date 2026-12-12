<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useData, Content } from 'vitepress'
import Signet from '../components/Signet.vue'
import CmcGate from '../components/CmcGate.vue'
import { data as entries } from '../data/entries.data'
import { hasClearance } from '../lib/cmc'

const { frontmatter } = useData()
const gate = ref<InstanceType<typeof CmcGate> | null>(null)
const mounted = ref(false)
const cleared = computed(() => mounted.value && hasClearance())

onMounted(() => {
  mounted.value = true
})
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

      <div class="cmc-quick">
        <button class="cmc-quick__btn" type="button" @click="gate?.open()">
          <span class="cmc-quick__label">快速 CMC 相位稳定测试</span>
          <span class="cmc-quick__sub">
            {{ cleared ? '临时证书有效 · 本会话' : '约 20 秒 · 无检测设备也可完成' }}
          </span>
        </button>
        <span class="cmc-quick__hint">用于登记了 CMC 相位门槛的档案调阅</span>
      </div>
    </header>

    <CmcGate ref="gate" mode="quick" />

    <Content />
  </div>
</template>
