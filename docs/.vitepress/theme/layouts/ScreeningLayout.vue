<script setup lang="ts">
import { withBase } from 'vitepress'
import ScreeningGame from '../components/ScreeningGame.vue'
</script>

<template>
  <div class="scr-page">
    <header class="scr-top">
      <a class="scr-back" :href="withBase('/')">← 对外档室</a>
      <div class="scr-brand">
        <span class="scr-brand__mark">CFS</span>
        <div>
          <p class="scr-brand__kicker">CENTER FIRING STAR / SPECTRUM SCREENING</p>
          <h1>CMC 频谱筛查站</h1>
        </div>
      </div>
      <span class="scr-top__meta">T5 LY 4812-204 / UN</span>
    </header>

    <ScreeningGame />
  </div>
</template>

<style scoped>
.scr-page {
  min-height: 100vh;
  background: var(--bg);
  color: var(--ink);
}

.scr-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  max-width: 1180px;
  margin: 0 auto;
  padding: 26px 28px 0;
  border-bottom: 1px solid var(--line);
  padding-bottom: 20px;
}

.scr-back {
  flex: none;
  font: 500 10px/1 var(--mono);
  letter-spacing: 0.08em;
  color: var(--ink-3);
  text-decoration: none;
}

.scr-back:hover,
.scr-back:focus-visible {
  color: var(--brand-ink);
}

.scr-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.scr-brand__mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--brand);
  color: var(--brand-ink);
  font: 600 10px/1 var(--mono);
  letter-spacing: 0.06em;
}

.scr-brand__kicker {
  margin: 0 0 5px;
  color: var(--ink-3);
  font: 500 8.5px/1.3 var(--mono);
  letter-spacing: 0.16em;
}

.scr-brand h1 {
  margin: 0;
  font: 600 22px/1.2 var(--serif);
  letter-spacing: 0.08em;
  color: var(--ink);
}

.scr-top__meta {
  flex: none;
  color: var(--ink-3);
  font: 400 9px/1.4 var(--mono);
  letter-spacing: 0.1em;
  text-align: right;
}

@media (max-width: 720px) {
  .scr-top {
    padding: 18px 16px 14px;
    gap: 10px;
  }
  .scr-brand__kicker {
    display: none;
  }
  .scr-brand h1 {
    font-size: 18px;
  }
  .scr-top__meta {
    display: none;
  }
  .scr-brand__mark {
    width: 28px;
    height: 28px;
    font-size: 8px;
  }
}
</style>
