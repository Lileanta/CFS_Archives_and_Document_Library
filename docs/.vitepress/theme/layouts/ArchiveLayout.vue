<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useData, withBase, Content } from 'vitepress'
import FileHeader from '../components/FileHeader.vue'
import DispositionRecord from '../components/DispositionRecord.vue'
import CmcGate from '../components/CmcGate.vue'
import ReadingResume from '../components/ReadingResume.vue'
import { disciplineName, sourceName } from '../lib/archive'
import { hasClearance } from '../lib/cmc'

const { frontmatter } = useData()

const polluted = computed(() => Number(frontmatter.value.pollution ?? 0) >= 0.5)
const indent = computed(() => frontmatter.value.indent === true)

/** 档头里的 CMC 相位门槛；0 表示公开 */
const cmcThreshold = ref(Math.max(0, Math.min(1, Number(frontmatter.value.cmcRequire ?? 0))))
const forced = ref(false)
const gate = ref<InstanceType<typeof CmcGate> | null>(null)
const mounted = ref(false)

const cleared = computed(() => mounted.value && hasClearance())
const locked = computed(
  () => mounted.value && (cmcThreshold.value > 0 || forced.value) && !hasClearance()
)
/** SSR 首屏就挡住带门槛的正文，避免水合前闪读 */
const ssrLocked = computed(
  () => !mounted.value && Number(frontmatter.value.cmcRequire ?? 0) > 0
)

onMounted(() => {
  // 演示/测试钩子：?cmc 或 ?cmc=0.9 强制给本页加门槛，不写进正文
  const raw = new URLSearchParams(window.location.search).get('cmc')
  if (raw !== null) {
    forced.value = true
    const value = Number(raw)
    cmcThreshold.value = Math.max(
      cmcThreshold.value,
      value > 0 && value < 1 ? value : 0.72
    )
  }
  mounted.value = true
  if (forced.value) gate.value?.open()
  else if (cmcThreshold.value > 0 && !hasClearance()) gate.value?.open()
})
</script>

<template>
  <article
    class="file"
    :data-taint="polluted ? 'high' : 'none'"
    :class="{ 'is-cmc-locked': locked || ssrLocked }"
    data-pagefind-body
  >
    <nav class="crumb" data-pagefind-ignore>
      <a :href="withBase('/')">对外档室</a>
      <span class="crumb__sep">/</span>
      <span>{{ frontmatter.discipline }} · {{ disciplineName(frontmatter.discipline) }}</span>
      <span class="crumb__sep">/</span>
      <span>{{ sourceName(frontmatter.source) }}</span>
      <span class="crumb__sep">/</span>
      <span>{{ frontmatter.title }}</span>
    </nav>

    <FileHeader
      :fm="frontmatter"
      :cmc-require="cmcThreshold"
      :cmc-cleared="cleared"
      @request-cmc="gate?.open()"
    />

    <div v-if="locked" class="cmc-lock" role="status">
      <div class="cmc-lock__head">
        <span class="cmc-lock__label">CMC 相位门槛 {{ cmcThreshold.toFixed(2) }}</span>
        <span class="cmc-lock__state">未检测</span>
      </div>
      <p>
        本条目登记了 CMC 相位阅读门槛。完成一次临时相位稳定检测，正文才会解锁；检测结果只在本会话内有效。
      </p>
      <button class="cmc-lock__btn" type="button" @click="gate?.open()">开始 CMC 检测</button>
    </div>

    <div
      class="arch-body"
      :class="{ 'arch-body--indent': indent }"
      :data-pagefind-ignore="cmcThreshold > 0 ? '' : null"
    >
      <Content />
    </div>

    <DispositionRecord :fm="frontmatter" :data-pagefind-ignore="cmcThreshold > 0 ? '' : null" />

    <CmcGate ref="gate" :threshold="cmcThreshold" mode="doc" />
    <ReadingResume :locked="locked || ssrLocked" />
  </article>
</template>
