<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import StatusSeal from './StatusSeal.vue'
import PollutionMeter from './PollutionMeter.vue'
import { normalizeRefs, disciplineName, sourceName } from '../lib/archive'

const props = withDefaults(
  defineProps<{ fm: Record<string, any>; cmcRequire?: number; cmcCleared?: boolean }>(),
  { cmcRequire: 0, cmcCleared: false }
)
const emit = defineEmits<{ (e: 'request-cmc'): void }>()

const refs = computed(() => normalizeRefs(props.fm.refs))
const read = computed(() => String(props.fm.read ?? '公开'))
const restricted = computed(() => props.fm.readLevel === 'restricted')
const kind = computed(() => String(props.fm.kind ?? '').trim())
const tier = computed(() => String(props.fm.tier ?? '').trim())
const cmc = computed(() =>
  Math.max(0, Math.min(1, Number(props.cmcRequire || props.fm.cmcRequire || 0)))
)
</script>

<template>
  <header class="filehead">
    <!-- 档头元数据不进检索正文：否则「归档维度」「学科」这类字段名会让
         每个条目都命中，摘要也会从被截断的档号中间开始。档号查询由检索面板
         直接按条目数据精确匹配，不依赖索引。 -->
    <div class="filehead__band" data-pagefind-ignore>
      <span class="filehead__code">{{ fm.code }}</span>
      <StatusSeal :status="fm.status" variant="band" />
    </div>

    <h1 class="filehead__title">{{ fm.title }}</h1>
    <p v-if="fm.subtitle" class="filehead__sub">{{ fm.subtitle }}</p>
    <p v-else-if="kind && tier" class="filehead__sub">{{ kind }} · {{ tier }}</p>
    <p v-else-if="kind" class="filehead__sub">{{ kind }}</p>

    <dl class="filehead__meta" data-pagefind-ignore>
      <div>
        <dt>版号</dt>
        <dd>「{{ fm.revision ?? '—' }}」</dd>
      </div>
      <div>
        <dt>初始污染指数</dt>
        <dd><PollutionMeter :value="fm.pollution ?? 0" /></dd>
      </div>

      <div class="is-wide">
        <dt>归档维度</dt>
        <dd class="dims">
          <span class="dim">
            <em>学科</em>{{ fm.discipline }} · {{ disciplineName(fm.discipline) }}
          </span>
          <span class="dim">
            <em>来源</em>{{ fm.source }} · {{ sourceName(fm.source) }}
          </span>
          <span v-if="kind" class="dim"><em>类型</em>{{ kind }}</span>
          <span v-if="tier" class="dim"><em>层级</em>{{ tier }}</span>
        </dd>
      </div>

      <div class="is-wide">
        <dt>可阅读权限</dt>
        <dd>【{{ read }}】<template v-if="restricted"> · 受限层级</template></dd>
      </div>
      <div v-if="cmc > 0" class="is-wide">
        <dt>CMC 相位门槛</dt>
        <dd>
          <span class="cmc-threshold">{{ cmc.toFixed(2) }}</span>
          <span class="cmc-state" :class="{ 'is-clear': cmcCleared }">
            {{ cmcCleared ? '临时证书有效' : '未检测' }}
          </span>
          <button
            v-if="!cmcCleared"
            class="cmc-state__btn"
            type="button"
            @click="emit('request-cmc')"
          >
            开始检测
          </button>
        </dd>
      </div>
      <div v-if="fm.write" class="is-wide">
        <dt>可修正权限</dt>
        <dd>{{ fm.write }}</dd>
      </div>

      <div class="is-wide">
        <dt>引用文件</dt>
        <dd>
          <span v-if="!refs.length">「无」</span>
          <span v-else class="refs">
            <template v-for="(r, i) in refs" :key="`${r.code}-${i}`">
              <a
                v-if="r.url"
                class="ref"
                :href="withBase(r.url)"
                :title="`调阅 ${r.code}`"
              >
                <span>{{ r.code }}</span>
                <span v-if="r.title" class="ref__title">（{{ r.title }}）</span>
              </a>
              <span
                v-else
                class="ref ref--void"
                role="button"
                tabindex="0"
                :data-void="r.code"
                :title="`${r.code} · 未入库`"
              >
                <span>{{ r.code }}</span>
                <span v-if="r.title" class="ref__title">（{{ r.title }}）</span>
              </span>
            </template>
          </span>
        </dd>
      </div>
    </dl>
  </header>
</template>
