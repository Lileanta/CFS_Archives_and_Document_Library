<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import {
  ELEMENTS,
  YUNENG_CODE,
  hashString,
  makeRng,
  type ElementData,
  type RoundResult,
} from '../lib/screening'

const props = withDefaults(
  defineProps<{
    open?: boolean
    round: RoundResult | null
    regime?: 0 | 1 | 2
  }>(),
  { open: false, regime: 0 }
)

const emit = defineEmits<{ (e: 'close'): void }>()

const codes = reactive<Record<number, string>>({})
const done = reactive<Record<number, boolean>>({})
const rolling = ref(false)
let timer: number | undefined
let startedAt = 0

interface Slot {
  el: ElementData
  final: string
  delay: number
  duration: number
  lockTimes: number[]
  rng: () => number
}

let slots: Slot[] = []

const hitSet = computed(() => new Set<number>((props.round?.events ?? []).map((e) => e.z)))
const yunengHit = computed(() => {
  const round = props.round
  if (!round) return false
  if (round.mainYuneng || round.sub.some((s) => s.yuneng)) return true
  return round.chain.generations.some((gen) => gen.children.some((child) => child.yuneng))
})
const yunengDisplay = computed(() =>
  props.regime > 0 ? YUNENG_CODE.slice(0, 9) : YUNENG_CODE
)
const pinnedRows = computed(() => ELEMENTS.filter((el) => hitSet.value.has(el.z)))
const restRows = computed(() => ELEMENTS.filter((el) => !hitSet.value.has(el.z)))

function codeFor(el: ElementData) {
  return props.round?.codeSet.byZ[el.z] ?? '—'.repeat(15)
}

function randomDigits(count: number, rng: () => number) {
  let out = ''
  for (let i = 0; i < count; i++) out += Math.floor(rng() * 10)
  return out
}

function lockCode(row: ElementData) {
  codes[row.z] = codeFor(row)
  done[row.z] = true
}

function startReveal() {
  stopReveal()
  const round = props.round
  if (!round) return
  doneStateReset()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  slots = []
  for (const el of ELEMENTS) {
    const final = codeFor(el)
    const rng = makeRng(hashString(`${round.uid}|slot|${el.z}|${props.regime}`))
    const delay = Math.floor(rng() * 380)
    const duration = 1050 + Math.floor(rng() * 950)
    const lockTimes = Array.from(
      { length: final.length },
      (_, index) => delay + duration * ((index + 1) / final.length)
    )
    slots.push({ el, final, delay, duration, lockTimes, rng })
    codes[el.z] = randomDigits(final.length, rng)
    done[el.z] = false
  }
  if (reduced) {
    slots.forEach((slot) => lockCode(slot.el))
    return
  }
  rolling.value = true
  startedAt = performance.now()
  timer = window.setInterval(tick, 70)
}

function doneStateReset() {
  for (const el of ELEMENTS) done[el.z] = false
}

function tick() {
  const elapsed = performance.now() - startedAt
  let allDone = true
  for (const slot of slots) {
    if (elapsed >= slot.delay + slot.duration) {
      if (!done[slot.el.z]) {
        codes[slot.el.z] = slot.final
        done[slot.el.z] = true
      }
      continue
    }
    allDone = false
    if (elapsed < slot.delay) {
      // 尚未开始的行保持待机乱码
      codes[slot.el.z] = randomDigits(slot.final.length, slot.rng)
      continue
    }
    let out = ''
    for (let i = 0; i < slot.final.length; i++) {
      out +=
        elapsed >= slot.lockTimes[i]
          ? slot.final[i]
          : String(Math.floor(slot.rng() * 10))
    }
    codes[slot.el.z] = out
  }
  if (allDone) stopReveal()
}

function stopReveal() {
  if (timer) {
    window.clearInterval(timer)
    timer = undefined
  }
  rolling.value = false
}

function close() {
  emit('close')
}

watch(
  () => [props.open, props.round?.uid] as const,
  ([open]) => {
    if (open) startReveal()
    else stopReveal()
  },
  { immediate: true }
)

onBeforeUnmount(stopReveal)
</script>

<template>
  <aside class="sc-drawer" :class="{ 'is-open': open }" aria-label="元素对应码抽屉">
    <div class="sc-drawer__scrim" @click="close" />
    <div class="sc-drawer__panel">
      <header class="sc-drawer__head">
        <div>
          <p class="sc-drawer__kicker">ELEMENT CODE REGISTER</p>
          <h2>元素对应码</h2>
        </div>
        <button class="sc-drawer__close" type="button" aria-label="关闭元素对应码" @click="close">×</button>
      </header>

      <div class="sc-drawer__fixed">
        <div class="sc-yuneng" :class="{ 'is-hit': yunengHit }">
          <div>
            <p class="sc-yuneng__label">驭能法师签名</p>
            <p class="sc-yuneng__name">历史档案条目 · 常年陈列</p>
          </div>
          <span class="sc-yuneng__code">{{ yunengDisplay }}</span>
        </div>

        <div v-if="pinnedRows.length" class="sc-pinned">
          <p class="sc-pinned__title">命中条目 · {{ pinnedRows.length }}</p>
          <div class="sc-pinned__rows">
            <div v-for="el in pinnedRows" :key="el.z" class="sc-code-row is-hit is-pinned">
              <span class="sc-code-row__name">{{ el.name }}</span>
              <span class="sc-code-row__code">{{ codes[el.z] || codeFor(el) }}</span>
              <span class="sc-code-row__category">{{ el.category }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="sc-drawer__scroll">
        <div class="sc-code-head">
          <span>元素名</span>
          <span>15 位对应码</span>
          <span>归属类别</span>
        </div>
        <div
          v-for="el in restRows"
          :key="el.z"
          class="sc-code-row"
          :class="{ 'is-hit': hitSet.has(el.z), 'is-done': done[el.z] }"
        >
          <span class="sc-code-row__name">{{ el.name }}</span>
          <span class="sc-code-row__code">{{ codes[el.z] || codeFor(el) }}</span>
          <span class="sc-code-row__category">{{ el.category }}</span>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sc-drawer {
  position: fixed;
  inset: 0;
  z-index: 420;
  pointer-events: none;
}

.sc-drawer__scrim {
  position: absolute;
  inset: 0;
  background: rgba(3, 7, 12, 0.28);
  opacity: 0;
  transition: opacity 0.35s var(--ease);
}

.sc-drawer__panel {
  position: absolute;
  top: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  width: min(500px, 100vw);
  height: 100%;
  border-left: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow-3);
  transform: translateX(102%);
  transition: transform 0.5s var(--ease);
  pointer-events: auto;
}

.sc-drawer.is-open .sc-drawer__scrim {
  opacity: 1;
  pointer-events: auto;
}

.sc-drawer.is-open .sc-drawer__panel {
  transform: translateX(0);
}

.sc-drawer__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 22px 14px;
  border-bottom: 1px solid var(--line);
}

.sc-drawer__kicker {
  margin: 0 0 8px;
  color: var(--ink-3);
  font: 500 8.5px/1 var(--mono);
  letter-spacing: 0.16em;
}

.sc-drawer__head h2 {
  margin: 0;
  color: var(--ink);
  font: 600 22px/1.2 var(--serif);
  letter-spacing: 0.06em;
}

.sc-drawer__close {
  width: 28px;
  height: 28px;
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font: 24px/1 var(--mono);
  cursor: pointer;
}

.sc-drawer__fixed {
  flex: none;
  padding: 12px 16px 8px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}

.sc-yuneng {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  box-shadow: 0 0 12px rgba(94, 164, 212, 0.14);
}

.sc-yuneng.is-hit {
  border-color: var(--brand);
  background: var(--brand-wash);
  box-shadow: 0 0 18px rgba(46, 117, 182, 0.2);
}

.sc-yuneng__label {
  margin: 0 0 5px;
  color: var(--ink-3);
  font: 500 8.5px/1 var(--mono);
  letter-spacing: 0.12em;
}

.sc-yuneng__name {
  margin: 0;
  color: var(--ink);
  font: 500 12px/1.3 var(--serif);
}

.sc-yuneng__code {
  flex: none;
  color: #5ea4d4;
  font: 500 15px/1 var(--mono);
  letter-spacing: 0.08em;
}

.sc-yuneng.is-hit .sc-yuneng__code {
  color: var(--brand-ink);
}

.sc-pinned {
  margin-top: 10px;
}

.sc-pinned__title {
  margin: 0 0 6px;
  color: var(--brand-ink);
  font: 500 8.5px/1 var(--mono);
  letter-spacing: 0.12em;
}

.sc-pinned__rows {
  max-height: 130px;
  overflow: auto;
  border: 1px solid color-mix(in srgb, var(--brand) 35%, var(--line));
}

.sc-drawer__scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 4px 16px 26px;
}

.sc-code-head,
.sc-code-row {
  display: grid;
  grid-template-columns: 1fr 1.7fr 0.85fr;
  gap: 12px;
  align-items: baseline;
}

.sc-code-head {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 10px 2px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-3);
  font: 500 8px/1 var(--mono);
  letter-spacing: 0.08em;
}

.sc-code-row {
  padding: 8px 2px;
  border-bottom: 1px solid var(--line-2);
}

.sc-code-row.is-hit {
  background: var(--brand-wash);
}

.sc-code-row.is-done .sc-code-row__code {
  color: var(--ink);
}

.sc-code-row__name {
  color: var(--ink);
  font: 500 12px/1.4 var(--serif);
}

.sc-code-row__code {
  color: var(--ink-3);
  font: 500 11.5px/1.4 var(--mono);
  letter-spacing: 0.04em;
  word-break: break-all;
}

.sc-code-row__category {
  color: var(--ink-3);
  font: 400 8.5px/1.4 var(--mono);
}

.sc-code-row.is-pinned {
  background: color-mix(in srgb, var(--brand-wash) 70%, var(--surface));
}

.sc-code-row.is-pinned .sc-code-row__code {
  color: var(--brand-ink);
}

@media (max-width: 720px) {
  .sc-drawer__panel {
    width: 100vw;
    border-left: 0;
  }
  .sc-code-head,
  .sc-code-row {
    grid-template-columns: 0.8fr 1.8fr 0.8fr;
    gap: 6px;
  }
  .sc-code-row__code {
    font-size: 10px;
  }
  .sc-yuneng__code {
    font-size: 12px;
  }
}
</style>
