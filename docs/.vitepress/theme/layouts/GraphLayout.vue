<script setup lang="ts">
import { withBase } from 'vitepress'
import { data as graphData } from '../data/graph.data'
import ReferenceGraph from '../components/ReferenceGraph.vue'

const nodeCount = graphData.nodes.length
const edgeCount = graphData.edges.length
const missingRefs = graphData.missingRefs ?? 0
const groupCount = new Set(graphData.nodes.map((node) => node.cluster)).size
</script>

<template>
  <div class="graph-page">
    <header class="graph-top">
      <a class="graph-back" :href="withBase('/')">← 对外档室</a>
      <div class="graph-heading">
        <h1>引用链图</h1>
        <p>REFERENCE GRAPH · 中启星对外档室</p>
      </div>
      <div class="graph-stats">{{ nodeCount }} 节点 · {{ groupCount }} 文件夹 · {{ edgeCount }} 条引用</div>
      <div class="graph-legend">
        <span><i class="solid" />引用</span>
        <span v-if="missingRefs" class="is-missing">{{ missingRefs }} 条引用未入库，未绘制</span>
        <span class="is-hint">拖动平移 · 滚轮缩放</span>
      </div>
    </header>
    <div class="graph-body">
      <ReferenceGraph :data="graphData" />
    </div>
  </div>
</template>

<style scoped>
/* 引用链图是全屏独立页，底色比档室夜间更深（近黑），
   所以不能直接借用 --ink-3 那套为纸面调的墨色：在 #070b11 上它只有 4.0:1。
   这里声明一组该页专用的墨阶，层级关系与档室一致，数值按近黑底重算。 */
.graph-page {
  --g-bg: #05080d;
  --g-bar: #070b11;
  --g-ink: #e6edf5;
  --g-ink-2: #aebccb;
  --g-ink-3: #8c9bab;
  --g-line: rgba(255, 255, 255, 0.08);

  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
  background: var(--g-bg);
  color: var(--g-ink);
}

.graph-top {
  flex: none;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 24px;
  padding: 12px 22px;
  border-bottom: 1px solid var(--g-line);
  background: var(--g-bar);
}

.graph-back {
  font: 10px/1.5 var(--mono);
  letter-spacing: 0.08em;
  color: var(--g-ink-2);
  text-decoration: none;
  white-space: nowrap;
}

.graph-back:hover {
  color: #e4c08a;
}

.graph-heading {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.graph-heading h1 {
  margin: 0;
  padding: 0;
  border: 0;
  font: 500 22px/1.3 var(--serif);
  letter-spacing: 0.14em;
  color: #fff;
}

.graph-heading p {
  margin: 0;
  /* 8px 的拉丁副题原来压到 32% 白，等于一条灰雾；提到可读，再靠字号区分层级 */
  font: 9px/1.4 var(--mono);
  letter-spacing: 0.16em;
  color: var(--g-ink-3);
}

.graph-stats {
  font: 10px/1.5 var(--mono);
  letter-spacing: 0.04em;
  color: var(--g-ink-2);
}

.graph-legend {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-left: auto;
  font: 9px/1.5 var(--mono);
  color: var(--g-ink-2);
}

.graph-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.graph-legend i {
  display: inline-block;
  width: 22px;
  height: 0;
  border-top: 1px solid #7fa7c7;
}

.graph-legend i.dash {
  border-top-style: dashed;
  border-top-color: #8f98a6;
}

.graph-legend .is-missing {
  color: #d8a36f;
}

.graph-legend .is-hint {
  color: var(--g-ink-3);
}

.graph-body {
  flex: 1;
  min-height: 0;
}

@media (max-width: 900px) {
  .graph-top {
    gap: 8px 14px;
    padding: 10px 14px;
  }

  .graph-heading {
    gap: 8px;
  }

  .graph-heading h1 {
    font-size: 18px;
  }

  .graph-legend {
    margin-left: 0;
  }

  .graph-legend .is-hint {
    display: none;
  }
}

@media (max-width: 620px) {
  .graph-heading p,
  .graph-stats {
    display: none;
  }

  .graph-legend {
    width: 100%;
    order: 4;
  }
}
</style>
