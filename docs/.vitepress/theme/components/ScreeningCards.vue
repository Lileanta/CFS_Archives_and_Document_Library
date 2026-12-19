<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ELEMENTS, hashString, makeRng, type ElementCodeSet, type ElementData } from '../lib/screening'

interface CardStat {
  count: number
  maxE: number
  history: { round: number; source: string; e: number }[]
}

interface OverviewData {
  total: number
  lit: number
  mask: boolean[]
}

const props = withDefaults(
  defineProps<{
    stats?: Record<number, CardStat>
    codeSet?: ElementCodeSet | null
    overviewData?: OverviewData | null
  }>(),
  { stats: () => ({}), codeSet: null, overviewData: null }
)

const emit = defineEmits<{ (e: 'clear'): void }>()

const view = ref<'cards' | 'periodic'>('cards')
const overview = ref(false)
const selected = ref<ElementData | null>(null)
const overviewCanvas = ref<HTMLCanvasElement | null>(null)

const thumbnails = new Map<number, boolean[]>()
for (const el of ELEMENTS) {
  const rng = makeRng(hashString(`cmc-thumb|${el.z}`))
  thumbnails.set(
    el.z,
    Array.from({ length: 60 }, () => rng() > 0.58)
  )
}

function statFor(z: number) {
  return props.stats[z] ?? { count: 0, maxE: 0, history: [] }
}

const hitCards = computed(
  () => ELEMENTS.filter((el) => statFor(el.z).count > 0).length
)
const hitRate = computed(() => ((hitCards.value / ELEMENTS.length) * 100).toFixed(1))
const overviewTotal = computed(() => props.overviewData?.total ?? 0)
const overviewLit = computed(() => props.overviewData?.lit ?? 0)
const overviewRate = computed(() =>
  overviewTotal.value > 0 ? ((overviewLit.value / overviewTotal.value) * 100).toFixed(2) : '0.00'
)

function drawOverview() {
  const canvas = overviewCanvas.value
  if (!canvas) return
  const data = props.overviewData
  const total = data?.total ?? 0
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const canvasWrap = canvas.parentElement
  const available = Math.max(280, (canvasWrap?.clientWidth || 840) - 20)
  const cols = Math.min(100, Math.max(1, total))
  const rows = Math.max(1, Math.ceil(total / cols))
  const width = Math.min(860, available)
  const pitch = width / cols
  const height = Math.max(36, rows * pitch)
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  canvas.style.width = '100%'
  canvas.style.aspectRatio = `${width} / ${height}`
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)

  for (let index = 0; index < total; index++) {
    const col = index % cols
    const row = Math.floor(index / cols)
    const x = (col + 0.5) * pitch
    const y = (row + 0.5) * pitch
    const lit = Boolean(data?.mask?.[index])
    ctx.beginPath()
    ctx.arc(x, y, Math.max(0.8, pitch * (lit ? 0.28 : 0.16)), 0, Math.PI * 2)
    ctx.fillStyle = lit ? '#8ac7ff' : 'rgba(115, 139, 164, 0.34)'
    ctx.fill()
  }
}

function handleResize() {
  if (overview.value) drawOverview()
}

const cards = computed(() =>
  ELEMENTS.map((el) => ({
    el,
    stat: statFor(el.z),
  }))
)

function select(el: ElementData) {
  selected.value = el
}

function closeDetail() {
  selected.value = null
}

function clear() {
  if (window.confirm('清除当前浏览器的元素命中计数与历史？')) emit('clear')
}

function codeFor(el: ElementData) {
  return props.codeSet?.byZ[el.z] ?? '—'
}

function matchesFor(el: ElementData) {
  return statFor(el.z).history
}

watch(overview, async (open) => {
  if (!open) return
  await nextTick()
  drawOverview()
})

watch(
  () => props.overviewData,
  async () => {
    if (!overview.value) return
    await nextTick()
    drawOverview()
  }
)

onMounted(() => window.addEventListener('resize', handleResize))
onBeforeUnmount(() => window.removeEventListener('resize', handleResize))
</script>

<template>
  <section class="sc-cards" aria-label="元素库">
    <header class="sc-cards__head">
      <div>
        <p class="sc-cards__kicker">ELEMENT ARCHIVE · 118 ITEMS</p>
        <h2>元素库</h2>
      </div>
      <div class="sc-cards__tools">
        <button
          type="button"
          class="sc-cards__tool"
          :class="{ 'is-on': view === 'cards' }"
          @click="view = 'cards'; overview = false"
        >
          卡片阵列
        </button>
        <button
          type="button"
          class="sc-cards__tool"
          :class="{ 'is-on': view === 'periodic' }"
          @click="view = 'periodic'; overview = false"
        >
          元素周期表
        </button>
        <button type="button" class="sc-cards__tool" @click="overview = !overview">
          {{ overview ? '返回' : '总览' }}
        </button>
        <button type="button" class="sc-cards__tool sc-cards__clear" @click="clear">清除记录</button>
      </div>
    </header>

    <div class="sc-cards__summary">
      <span v-if="overview">点亮 {{ overviewLit }} / 总数 {{ overviewTotal }}（{{ overviewRate }}%）</span>
      <span v-else>命中 {{ hitCards }} / 总条目 {{ cards.length }}（{{ hitRate }}%）</span>
      <span v-if="overview" class="sc-cards__summary-note">暗点=未命中 UID，亮点=共振 UID</span>
    </div>

    <Transition name="sc-overview">
      <div v-if="overview" key="overview" class="sc-overview" @click="overview = false">
        <div class="sc-overview__counts">
          <div>
            <span>总数</span>
            <strong>{{ overviewTotal }}</strong>
          </div>
          <div>
            <span>点亮</span>
            <strong>{{ overviewLit }}</strong>
          </div>
          <div>
            <span>占比</span>
            <strong>{{ overviewRate }}%</strong>
          </div>
        </div>
        <div class="sc-overview__canvas-wrap">
          <canvas ref="overviewCanvas" aria-label="送筛 UID 点阵总览"></canvas>
        </div>
        <p class="sc-overview__legend">
          每个点代表 1 条初始送筛 UID（主 CMC + 副 CMC）；亮点为元素共振。
        </p>
        <p class="sc-overview__hint">点击任意位置返回</p>
      </div>

      <div v-else key="browse" class="sc-cards__browse">
        <div v-if="view === 'cards'" class="sc-cards__grid">
          <button
            v-for="row in cards"
            :key="row.el.z"
            type="button"
            class="sc-card"
            :class="{ 'is-hit': row.stat.count > 0 }"
            @click="select(row.el)"
          >
            <span class="sc-card__thumb" aria-hidden="true">
              <i
                v-for="(lit, index) in thumbnails.get(row.el.z)"
                :key="index"
                :class="{ 'is-lit': lit }"
              />
            </span>
            <span class="sc-card__body">
              <span class="sc-card__number">{{ String(row.el.z).padStart(3, '0') }} · {{ row.el.symbol }}</span>
              <strong>{{ row.el.name }}</strong>
              <span class="sc-card__brief">{{ row.el.brief }}</span>
            </span>
            <span v-if="row.stat.count" class="sc-card__hits">
              ×{{ row.stat.count }}
              <small v-if="row.stat.maxE">E{{ row.stat.maxE }}</small>
            </span>
          </button>
        </div>

        <div v-else class="sc-periodic-wrap">
          <div class="sc-periodic">
            <button
              v-for="row in cards"
              :key="row.el.z"
              type="button"
              class="sc-periodic__cell"
              :class="{ 'is-hit': row.stat.count > 0 }"
              :style="{ gridColumn: row.el.col, gridRow: row.el.row }"
              @click="select(row.el)"
            >
              <span class="sc-periodic__z">{{ row.el.z }}</span>
              <strong>{{ row.el.symbol }}</strong>
              <span class="sc-periodic__name">{{ row.el.name }}</span>
              <span v-if="row.stat.count" class="sc-periodic__hits">×{{ row.stat.count }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <div v-if="selected" class="sc-modal" role="dialog" aria-modal="true" aria-label="元素详情" @click.self="closeDetail">
      <div class="sc-modal__panel">
        <button class="sc-modal__close" type="button" aria-label="关闭" @click="closeDetail">×</button>
        <p class="sc-modal__kicker">ELEMENT DETAIL · {{ String(selected.z).padStart(3, '0') }}</p>
        <h3>{{ selected.name }} <small>{{ selected.symbol }}</small></h3>
        <p class="sc-modal__brief">{{ selected.brief }}</p>
        <dl class="sc-modal__meta">
          <div><dt>本场对应码</dt><dd class="sc-modal__code">{{ codeFor(selected) }}</dd></div>
          <div><dt>类别</dt><dd>{{ selected.category }}</dd></div>
          <div><dt>周期 / 族</dt><dd>{{ selected.period }} / {{ selected.group }}</dd></div>
          <div><dt>命中计数</dt><dd>{{ statFor(selected.z).count }}（最高 E{{ statFor(selected.z).maxE || '—' }}）</dd></div>
        </dl>
        <div class="sc-modal__history">
          <p>命中历史</p>
          <ol v-if="matchesFor(selected).length">
            <li v-for="(item, index) in matchesFor(selected)" :key="index">
              第 {{ item.round }} 轮 · {{ item.source === 'main' ? '主 CMC' : item.source === 'sub' ? '副 CMC' : '衍生子代' }}
              <span v-if="item.e">· E{{ item.e }}</span>
            </li>
          </ol>
          <p v-else class="sc-modal__empty">本浏览器尚无命中记录。</p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sc-cards {
  margin-top: 34px;
}

.sc-cards__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.sc-cards__kicker {
  margin: 0 0 8px;
  color: var(--ink-3);
  font: 500 8.5px/1 var(--mono);
  letter-spacing: 0.16em;
}

.sc-cards__head h2 {
  margin: 0;
  color: var(--ink);
  font: 600 26px/1.2 var(--serif);
  letter-spacing: 0.06em;
}

.sc-cards__tools {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}

.sc-cards__tool {
  padding: 7px 10px;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink-3);
  font: 500 9.5px/1 var(--mono);
  letter-spacing: 0.04em;
  cursor: pointer;
}

.sc-cards__tool:hover,
.sc-cards__tool:focus-visible,
.sc-cards__tool.is-on {
  border-color: var(--brand);
  background: var(--brand-wash);
  color: var(--brand-ink);
  outline: none;
}

.sc-cards__clear {
  color: var(--ink-3);
  border-color: var(--line-2);
}

.sc-cards__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin: 12px 0 16px;
  color: var(--ink-3);
  font: 400 9.5px/1.5 var(--mono);
}

.sc-cards__summary-note {
  color: var(--brand-ink);
}

.sc-cards__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
  gap: 10px;
}

.sc-card {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease;
}

.sc-card:hover,
.sc-card:focus-visible {
  border-color: var(--brand);
  background: var(--brand-wash);
  outline: none;
}

.sc-card.is-hit {
  border-color: var(--brand);
  background: var(--brand-wash);
  box-shadow: inset 2px 0 0 var(--brand);
}

.sc-card__thumb {
  display: grid;
  flex: none;
  grid-template-columns: repeat(20, 3px);
  grid-auto-rows: 3px;
  gap: 2px;
  width: 98px;
  padding-top: 4px;
}

.sc-card__thumb i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--ink-3);
  opacity: 0.18;
}

.sc-card__thumb i.is-lit {
  background: var(--brand);
  opacity: 0.72;
}

.sc-card__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 4px;
}

.sc-card__number {
  color: var(--ink-3);
  font: 400 8.5px/1.3 var(--mono);
  letter-spacing: 0.03em;
}

.sc-card__body strong {
  font: 600 15px/1.3 var(--serif);
  color: var(--ink);
}

.sc-card__brief {
  color: var(--ink-2);
  font: 400 10px/1.5 var(--mono);
}

.sc-card__hits {
  flex: none;
  margin-left: auto;
  color: var(--brand-ink);
  font: 500 10px/1.4 var(--mono);
  text-align: right;
}

.sc-card__hits small {
  display: block;
  color: var(--ink-3);
  font-size: 8px;
}

.sc-periodic-wrap {
  overflow-x: auto;
  padding-bottom: 10px;
}

.sc-periodic {
  display: grid;
  grid-template-columns: repeat(18, minmax(42px, 1fr));
  grid-template-rows: repeat(9, 42px);
  gap: 3px;
  min-width: 820px;
}

.sc-periodic__cell {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding: 2px;
  border: 1px solid var(--line-2);
  background: var(--surface);
  color: var(--ink-2);
  cursor: pointer;
}

.sc-periodic__cell:hover,
.sc-periodic__cell:focus-visible {
  border-color: var(--brand);
  background: var(--brand-wash);
  outline: none;
}

.sc-periodic__cell.is-hit {
  border-color: var(--brand);
  background: var(--brand-wash);
}

.sc-periodic__z {
  position: absolute;
  top: 3px;
  left: 4px;
  color: var(--ink-3);
  font: 400 7px/1 var(--mono);
}

.sc-periodic__cell strong {
  color: var(--ink);
  font: 600 13px/1 var(--mono);
}

.sc-periodic__name {
  margin-top: 2px;
  color: var(--ink-3);
  font: 400 7px/1 var(--serif);
}

.sc-periodic__hits {
  position: absolute;
  right: 3px;
  bottom: 2px;
  color: var(--brand-ink);
  font: 500 7px/1 var(--mono);
}

.sc-overview {
  cursor: pointer;
  border: 1px solid var(--line);
  background: var(--surface-2);
  padding: 16px;
}

.sc-overview__counts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  max-width: 860px;
  margin: 0 auto 12px;
}

.sc-overview__counts div {
  padding: 10px 12px;
  border: 1px solid var(--line-2);
  background: var(--surface);
}

.sc-overview__counts span {
  display: block;
  color: var(--ink-3);
  font: 400 8.5px/1 var(--mono);
  letter-spacing: 0.08em;
}

.sc-overview__counts strong {
  display: block;
  margin-top: 7px;
  color: var(--ink);
  font: 500 20px/1 var(--mono);
}

.sc-overview__canvas-wrap {
  max-width: 860px;
  margin: 0 auto;
  padding: 10px;
  border: 1px solid var(--line-2);
  background: var(--surface);
}

.sc-overview__canvas-wrap canvas {
  display: block;
  width: 100%;
  height: auto;
}

.sc-overview__legend {
  max-width: 860px;
  margin: 12px auto 0;
  color: var(--ink-3);
  font: 400 9px/1.6 var(--mono);
}

.sc-overview__hint {
  margin: 18px 0 0;
  color: var(--ink-3);
  font: 400 9px/1 var(--mono);
  text-align: center;
}

.sc-modal {
  position: fixed;
  inset: 0;
  z-index: 430;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(5, 10, 16, 0.64);
}

.sc-modal__panel {
  position: relative;
  width: min(540px, 100%);
  max-height: 86vh;
  overflow: auto;
  padding: 24px;
  border: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow-3);
}

.sc-modal__close {
  position: absolute;
  top: 10px;
  right: 12px;
  width: 28px;
  height: 28px;
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font: 24px/1 var(--mono);
  cursor: pointer;
}

.sc-modal__kicker {
  margin: 0 0 10px;
  color: var(--ink-3);
  font: 500 8.5px/1 var(--mono);
  letter-spacing: 0.14em;
}

.sc-modal__panel h3 {
  margin: 0;
  color: var(--ink);
  font: 600 28px/1.3 var(--serif);
}

.sc-modal__panel h3 small {
  color: var(--ink-3);
  font: 400 14px/1 var(--mono);
}

.sc-modal__brief {
  margin: 14px 0 18px;
  color: var(--ink-2);
  font: 400 13px/1.7 var(--serif);
}

.sc-modal__meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 0;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

.sc-modal__meta dt {
  color: var(--ink-3);
  font: 400 8.5px/1.4 var(--mono);
}

.sc-modal__meta dd {
  margin: 5px 0 0;
  color: var(--ink);
  font: 400 11px/1.6 var(--mono);
}

.sc-modal__code {
  word-break: break-all;
}

.sc-modal__history {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

.sc-modal__history > p:first-child {
  margin: 0 0 10px;
  color: var(--ink-3);
  font: 500 9px/1 var(--mono);
}

.sc-modal__history ol {
  margin: 0;
  padding-left: 18px;
  color: var(--ink-2);
  font: 400 10px/1.8 var(--mono);
}

.sc-modal__empty {
  margin: 0 !important;
  color: var(--ink-3) !important;
  font: 400 10px/1.6 var(--mono) !important;
}

.sc-overview-enter-active,
.sc-overview-leave-active {
  transition: opacity 1s var(--ease), transform 1s var(--ease);
}

.sc-overview-enter-from,
.sc-overview-leave-to {
  opacity: 0;
  transform: scale(1.05);
}

@media (max-width: 720px) {
  .sc-cards__head {
    align-items: flex-start;
    flex-direction: column;
  }
  .sc-cards__tools {
    justify-content: flex-start;
  }
  .sc-cards__grid {
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  }
  .sc-card__thumb {
    width: 60px;
    grid-template-columns: repeat(10, 3px);
  }
  .sc-cards__summary {
    align-items: flex-start;
    flex-direction: column;
    gap: 5px;
  }
  .sc-overview {
    padding: 12px;
  }
  .sc-overview__counts {
    gap: 5px;
  }
  .sc-overview__counts div {
    padding: 8px;
  }
  .sc-overview__counts strong {
    font-size: 16px;
  }
  .sc-modal__meta {
    grid-template-columns: 1fr;
  }
}
</style>
