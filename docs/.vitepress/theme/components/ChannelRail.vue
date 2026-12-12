<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, withBase } from 'vitepress'

const route = useRoute()
const hidden = computed(() => route.path.startsWith('/channel/'))
</script>

<template>
  <a
    v-if="!hidden"
    class="channel-rail"
    :href="withBase('/channel/ic-01.html')"
    title="内部频道"
    aria-label="进入内部频道"
  >
    <span class="channel-rail__dot" aria-hidden="true" />
    <span class="channel-rail__text">内部频道</span>
  </a>
</template>

<style scoped>
.channel-rail {
  position: fixed;
  top: 38%;
  right: 0;
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 7px;
  writing-mode: vertical-rl;
  text-orientation: mixed;
  background: var(--surface-2);
  border: 1px solid var(--line);
  border-right: 0;
  color: var(--ink-3);
  text-decoration: none;
  font: 9px/1 var(--mono);
  letter-spacing: 0.18em;
  transition: color 0.15s ease, background 0.15s ease;
}

.channel-rail:hover,
.channel-rail:focus-visible {
  color: var(--brand-ink);
  background: var(--brand-wash);
  outline: none;
}

.channel-rail__dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--brand);
  box-shadow: 0 0 7px rgba(46, 117, 182, 0.6);
}

.channel-rail__text {
  font: 9px/1 var(--mono);
  letter-spacing: 0.18em;
}

@media (max-width: 1100px) {
  .channel-rail {
    display: none;
  }
}
</style>
