<script setup lang="ts">
import { computed } from 'vue'
import type { ChainResult } from '../lib/screening'

const props = withDefaults(defineProps<{ chain?: ChainResult | null; factor?: number }>(), {
  chain: null,
  factor: 9,
})

const visible = computed(() => Boolean(props.chain && props.chain.rootHits.length))
const generations = computed(() => props.chain?.generations ?? [])
</script>

<template>
  <section v-if="visible" class="sc-chain" aria-label="E 级衍生链">
    <header class="sc-chain__head">
      <p>DERIVATION CHAIN</p>
      <h3>衍生链 · E{{ chain?.e }}</h3>
    </header>

    <div class="sc-chain__root">
      <span class="sc-chain__level">E1</span>
      <span class="sc-chain__node is-hit" />
      <span class="sc-chain__label">主 CMC · {{ chain?.rootHits.length }} 项匹配</span>
    </div>

    <div v-for="gen in generations" :key="gen.level" class="sc-chain__generation">
      <div class="sc-chain__level">E{{ gen.level }}</div>
      <div v-if="factor <= 9" class="sc-chain__row">
        <span
          v-for="(child, index) in gen.children"
          :key="index"
          class="sc-chain__node"
          :class="{
            'is-hit': child.hits.length > 0,
            'is-chosen': child.chosen,
            'is-dead': child.hits.length === 0,
          }"
          :title="child.hits.length ? `${child.hits.length} 项匹配` : '未命中'"
        />
      </div>
      <div v-else class="sc-chain__aggregate">
        <span class="sc-chain__note">99叉，仅显示命中支路</span>
        <span
          v-for="(child, index) in gen.children.filter((child) => child.hits.length > 0)"
          :key="index"
          class="sc-chain__node"
          :class="{ 'is-hit': true, 'is-chosen': child.chosen }"
          :title="`${child.hits.length} 项匹配`"
        />
        <span class="sc-chain__count">
          本代命中 {{ gen.children.filter((child) => child.hits.length > 0).length }} / {{ gen.children.length }}
        </span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sc-chain {
  margin: 24px 0 0;
  padding: 18px 20px;
  border: 1px solid var(--line);
  background: var(--surface-2);
}

.sc-chain__head p {
  margin: 0 0 5px;
  color: var(--ink-3);
  font: 500 8.5px/1 var(--mono);
  letter-spacing: 0.16em;
}

.sc-chain__head h3 {
  margin: 0;
  color: var(--ink);
  font: 600 16px/1.4 var(--serif);
  letter-spacing: 0.06em;
}

.sc-chain__root,
.sc-chain__generation {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
}

.sc-chain__generation {
  align-items: flex-start;
  flex-wrap: wrap;
}

.sc-chain__level {
  flex: none;
  width: 28px;
  color: var(--ink-3);
  font: 500 9px/1.6 var(--mono);
}

.sc-chain__label {
  color: var(--ink-2);
  font: 400 10px/1.5 var(--mono);
}

.sc-chain__row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.sc-chain__node {
  display: block;
  width: 10px;
  height: 10px;
  border: 1px solid var(--line);
  background: transparent;
}

.sc-chain__node.is-dead {
  opacity: 0.28;
}

.sc-chain__node.is-hit {
  border-color: var(--brand);
  background: var(--brand);
  box-shadow: 0 0 5px rgba(46, 117, 182, 0.25);
}

.sc-chain__node.is-chosen {
  background: var(--brand-ink);
  outline: 1px solid var(--brand-ink);
  outline-offset: 2px;
}

.sc-chain__aggregate {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.sc-chain__note {
  color: var(--ink-3);
  font: 400 9px/1.5 var(--mono);
}

.sc-chain__count {
  margin-left: 6px;
  color: var(--ink-2);
  font: 400 9px/1.5 var(--mono);
}

@media (max-width: 720px) {
  .sc-chain {
    padding: 14px;
  }
}
</style>
