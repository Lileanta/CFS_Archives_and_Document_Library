<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * CMC 签名视觉：20×3 随机点阵 + 编写员对应的正弦叠加波形。
 *
 * 波形种子只取编写员，所以同一编写员在不同文档里的波形一致；
 * 点阵种子取“编写员 + 档号”，所以每篇的点阵不同。
 * 原波 = 各分量正弦（半透明），主波 = 分量叠加后的总波（深色实线）。
 */

const props = withDefaults(
  defineProps<{
    author?: string
    code?: string
    signature?: string
  }>(),
  { author: '', code: '', signature: '' }
)

const cvs = ref<HTMLCanvasElement | null>(null)
const SIZE = 120

function hash(text: string) {
  let h = 2166136261
  for (const ch of String(text)) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619)
  return h >>> 0
}

function rng(seed: number) {
  let x = seed >>> 0
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x / 4294967296
  }
}

const seedText = computed(() => props.author || props.code || 'CFS')
const waves = computed(() => {
  const rand = rng(hash(seedText.value))
  return Array.from({ length: 3 }, () => ({
    freq: 1.2 + rand() * 2.9,
    amp: 0.13 + rand() * 0.2,
    phase: rand() * Math.PI * 2,
    speed: 0.4 + rand() * 0.9,
  }))
})
const sumAmp = computed(() => waves.value.reduce((sum, w) => sum + w.amp, 0) || 1)
const dots = computed(() => {
  const rand = rng(hash(`${props.author}|${props.code}`))
  return Array.from({ length: 60 }, () => rand() > 0.62)
})

let raf = 0
let ctx: CanvasRenderingContext2D | null = null
let t = 0

function draw() {
  const canvas = cvs.value
  if (!canvas || !ctx) return
  const w = SIZE
  const h = SIZE
  ctx.clearRect(0, 0, w, h)

  // 仪器网格
  ctx.lineWidth = 0.5
  ctx.strokeStyle = 'rgba(46, 117, 182, 0.12)'
  for (let x = 8; x < w; x += 11) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
    ctx.stroke()
  }
  for (let y = 8; y < h; y += 11) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }

  const center = h / 2
  const ampScale = (h * 0.34) / sumAmp.value

  // 原波：各分量，半透明但保持可读
  ctx.lineWidth = 0.95
  ctx.strokeStyle = 'rgba(46, 117, 182, 0.42)'
  for (const wave of waves.value) {
    ctx.beginPath()
    for (let x = 0; x <= w; x += 1) {
      const y =
        center +
        Math.sin((x / w) * Math.PI * 2 * wave.freq + wave.phase + t * wave.speed) *
          wave.amp *
          ampScale
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // 主波：叠加总波，比原波更深，但不压成近黑
  ctx.lineWidth = 1.4
  ctx.strokeStyle = '#2c5f8a'
  ctx.beginPath()
  for (let x = 0; x <= w; x += 1) {
    let raw = 0
    for (const wave of waves.value) {
      raw +=
        Math.sin((x / w) * Math.PI * 2 * wave.freq + wave.phase + t * wave.speed) *
        wave.amp
    }
    const y = center + raw * ampScale
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  // 中轴
  ctx.lineWidth = 0.5
  ctx.strokeStyle = 'rgba(46, 117, 182, 0.28)'
  ctx.beginPath()
  ctx.moveTo(0, center)
  ctx.lineTo(w, center)
  ctx.stroke()
}

function loop() {
  t += 0.012
  draw()
  raf = requestAnimationFrame(loop)
}

onMounted(() => {
  const canvas = cvs.value
  if (!canvas) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.round(SIZE * dpr)
  canvas.height = Math.round(SIZE * dpr)
  ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    draw()
  } else {
    raf = requestAnimationFrame(loop)
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div
    class="sigviz"
    role="img"
    :aria-label="`CMC 签名视觉 · ${author || '未标注'} · 20×3 点阵与叠加波形`"
    :title="`CMC 签名 · ${author || '未标注'}${signature ? ` · ${signature}` : ''}`"
  >
    <div class="sigviz__scope" aria-hidden="true">
      <canvas ref="cvs" />
    </div>
    <div class="sigviz__matrix" aria-hidden="true">
      <i v-for="(lit, i) in dots" :key="i" :class="{ 'is-lit': lit }" />
    </div>
  </div>
</template>

<style scoped>
.sigviz {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-width: 0;
  min-height: 0;
  margin-top: 11px;
  container-type: inline-size;
}

.sigviz__scope {
  width: 88px;
  height: 88px;
  width: clamp(64px, 22cqi, 120px);
  height: clamp(64px, 22cqi, 120px);
  flex: none;
  overflow: hidden;
  background: #dcebf8;
  border: 1px solid var(--line);
  box-shadow: inset 0 0 0 1px rgba(46, 117, 182, 0.08);
}

.sigviz__scope canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.sigviz__matrix {
  display: grid;
  grid-template-columns: repeat(20, 5px);
  grid-template-columns: repeat(20, clamp(4px, 1.35cqi, 8px));
  grid-auto-rows: 5px;
  grid-auto-rows: clamp(4px, 1.35cqi, 8px);
  gap: 5px;
  gap: clamp(4px, 1.1cqi, 7px);
  align-content: center;
  min-width: 0;
}

.sigviz__matrix i {
  width: 4px;
  height: 4px;
  width: clamp(4px, 1.35cqi, 8px);
  height: clamp(4px, 1.35cqi, 8px);
  border-radius: 50%;
  background: var(--ink-3);
  opacity: 0.3;
}

.sigviz__matrix i.is-lit {
  background: var(--brand);
  opacity: 0.92;
  box-shadow: 0 0 4px rgba(46, 117, 182, 0.35);
}

@media (max-width: 720px) {
  .sigviz {
    gap: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sigviz__matrix i.is-lit {
    box-shadow: none;
  }
}
</style>
