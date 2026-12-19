<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useData, withBase, Content } from 'vitepress'
import Signet from '../components/Signet.vue'
import CmcGate from '../components/CmcGate.vue'
import ReadingTrail from '../components/ReadingTrail.vue'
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

      <div class="submit-cta">
        <a class="submit-cta__btn" :href="withBase('/submit.html')">
          <span class="submit-cta__label">投稿</span>
          <span class="submit-cta__sub">向档室递交一份记录</span>
        </a>
        <span class="submit-cta__hint">邮箱制 · 3971955058@qq.com</span>
      </div>

      <div class="cmc-quick">
        <button class="cmc-quick__btn" type="button" @click="gate?.open()">
          <span class="cmc-quick__label">快速 CMC 相位稳定测试</span>
          <span class="cmc-quick__sub">
            {{ cleared ? '临时证书有效 · 本会话' : '约 20 秒 · 无检测设备也可完成' }}
          </span>
        </button>
        <span class="cmc-quick__hint">用于登记了 CMC 相位门槛的档案调阅</span>
        <a class="graph-entry" :href="withBase('/graph.html')" aria-label="打开引用链图">
          <i aria-hidden="true" />
          引用链图
        </a>
        <a class="screening-entry" :href="withBase('/screen.html')" aria-label="打开 CMC 频谱筛查">
          <i aria-hidden="true" />
          CMC 筛查
        </a>
      </div>

      <div class="channel-cta">
        <a class="channel-pill" :href="withBase('/channel/ic-01.html')" aria-label="进入内部频道">
          <i aria-hidden="true" />
          <span>内部频道</span>
          <small>IC-01 / IC-02</small>
        </a>
      </div>
    </header>

    <CmcGate ref="gate" mode="quick" />

    <ReadingTrail />

    <Content />
  </div>
</template>

<style scoped>
.submit-cta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  margin: 0 0 14px;
}

.submit-cta__btn {
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
  padding: 9px 15px;
  border: 1px solid var(--brand);
  background: var(--brand-wash);
  color: var(--brand-ink);
  text-decoration: none;
  transition: background 0.18s ease, color 0.18s ease;
}

.submit-cta__btn:hover,
.submit-cta__btn:focus-visible {
  background: var(--brand);
  color: #fff;
  outline: none;
}

.submit-cta__label {
  font: 500 11px/1 var(--mono);
  letter-spacing: 0.16em;
}

.submit-cta__sub {
  font: 9px/1.4 var(--mono);
  color: var(--ink-3);
}

.submit-cta__btn:hover .submit-cta__sub,
.submit-cta__btn:focus-visible .submit-cta__sub {
  color: rgba(255, 255, 255, 0.72);
}

.submit-cta__hint {
  font: 10px/1.6 var(--mono);
  letter-spacing: 0.04em;
  color: var(--ink-3);
}

.graph-entry {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--ink-2);
  text-decoration: none;
  font: 500 10px/1.3 var(--mono);
  letter-spacing: 0.08em;
  transition: border-color 0.16s ease, color 0.16s ease;
}

.graph-entry i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--brand);
  box-shadow: 0 0 6px rgba(46, 117, 182, 0.5);
}

.graph-entry:hover,
.graph-entry:focus-visible {
  border-color: var(--brand);
  color: var(--brand-ink);
  outline: none;
}

.screening-entry {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--ink-2);
  text-decoration: none;
  font: 500 10px/1.3 var(--mono);
  letter-spacing: 0.08em;
  transition: border-color 0.16s ease, color 0.16s ease;
}

.screening-entry i {
  width: 6px;
  height: 6px;
  border: 1px solid var(--brand);
  background: transparent;
}

.screening-entry:hover,
.screening-entry:focus-visible {
  border-color: var(--brand);
  color: var(--brand-ink);
  outline: none;
}

.channel-cta {
  margin-top: 12px;
}

.channel-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 15px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--ink-2);
  text-decoration: none;
  font: 500 11px/1.3 var(--mono);
  letter-spacing: 0.08em;
  transition: border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
}

.channel-pill i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--brand);
  box-shadow: 0 0 6px rgba(46, 117, 182, 0.45);
}

.channel-pill small {
  font: 9px/1.3 var(--mono);
  letter-spacing: 0.04em;
  color: var(--ink-3);
}

.channel-pill:hover,
.channel-pill:focus-visible {
  border-color: var(--brand);
  background: var(--brand-wash);
  color: var(--brand-ink);
  outline: none;
}

@media (max-width: 720px) {
  .submit-cta {
    gap: 9px;
  }

  .submit-cta__hint {
    font-size: 9px;
  }
}
</style>
