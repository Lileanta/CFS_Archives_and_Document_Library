<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import {
  ELEMENTS,
  UID_LENGTH,
  cheatReport,
  hashString,
  makeRng,
  reportForRound,
  runCheat,
  runNormal,
  THEORETICAL_CHEAT_RATE,
  THEORETICAL_STANDARD_RATE,
  uidFromSamples,
  type CheatResult,
  type ElementCodeSet,
  type RoundResult,
  type Source,
} from '../lib/screening'
import ScreeningChain from './ScreeningChain.vue'
import ScreeningCards from './ScreeningCards.vue'
import ScreeningDrawer from './ScreeningDrawer.vue'

interface CardStat {
  count: number
  maxE: number
  history: { round: number; source: Source; e: number }[]
}

const CARD_KEY = 'cfs-screening-cards-v1'
const STAGE_HEIGHT = 640
const GRID_GAP = 20
const SMOOTH_DURATION = 0.6
const DISSOLVE_DURATION = 0.8
const FREE_DURATION = 0.5
const REASSEMBLE_DURATION = 1.2
const PULSE_DURATION = 0.2
const TOTAL_DURATION =
  SMOOTH_DURATION + DISSOLVE_DURATION + FREE_DURATION + REASSEMBLE_DURATION + PULSE_DURATION

const BASE_RGB = '46,117,182'
const COLD_RGB = '94,164,212'

const stage = ref<'intro' | 'draw' | 'animate' | 'result' | 'batch' | 'batchDone'>('intro')
const regime = ref<0 | 1 | 2>(0)
const raw = ref<number[]>(Array(UID_LENGTH).fill(Number.NaN))
const drawing = ref(false)
const error = ref('')
const currentRound = ref<RoundResult | null>(null)
const cheatResult = ref<CheatResult | null>(null)
const drawerOpen = ref(false)
const cheatWarning = ref<0 | 1 | 2>(0)
const hitDetailLevel = ref<number | null>(null)
const cardStats = reactive<Record<number, CardStat>>({})
const batchIndex = ref(0)
const batchStats = reactive({
  total: 0,
  resonant: 0,
  yuneng: 0,
  eCounts: new Array<number>(13).fill(0),
})

const canvas = ref<HTMLCanvasElement | null>(null)
const drawer = ref<InstanceType<typeof ScreeningDrawer> | null>(null)

let stageW = 1000
let ctx: CanvasRenderingContext2D | null = null
let raf = 0
let batchTimer = 0
let animating = false
let currentT = 0
let animStart = 0
let drawingLast: { x: number; y: number } | null = null
let smoothSamples: number[] = []
let gridScene: GridScene | null = null

interface Particle {
  frame: number
  sx: number
  sy: number
  fx: number
  fy: number
  tx: number
  ty: number
  color: string
  phase: number
  speed: number
}

interface LineFrame {
  x: number
  y: number
  w: number
  h: number
  hit: boolean
  color: string
  points: { x: number; y: number }[]
  dots: { x: number; y: number; lit: boolean }[]
  indexLabel: string
  feedback: string
  deviation: number
}

interface GridScene {
  frames: LineFrame[]
  particles: Particle[]
  sublines: number[][]
  sublineLayer: HTMLCanvasElement
  dotLayer: HTMLCanvasElement
}

interface StageLayout {
  traceLeft: number
  traceTop: number
  traceWidth: number
  traceHeight: number
  gridLeft: number
  gridTop: number
  gridWidth: number
  gridHeight: number
  frameHeight: number
}

function computeLayout(width: number): StageLayout {
  return {
    traceLeft: 18,
    traceTop: 24,
    traceWidth: width - 36,
    traceHeight: 110,
    gridLeft: 18,
    gridTop: 154,
    gridWidth: width - 36,
    gridHeight: STAGE_HEIGHT - 174,
    frameHeight: width >= 820 ? 120 : 96,
  }
}

let stageLayout: StageLayout = computeLayout(1000)

function gridRect(index: number, layout = stageLayout) {
  const width = (layout.gridWidth - GRID_GAP * 2) / 3
  const totalHeight = layout.frameHeight * 3 + GRID_GAP * 2
  const top = layout.gridTop + (layout.gridHeight - totalHeight) / 2
  return {
    x: layout.gridLeft + (index % 3) * (width + GRID_GAP),
    y: top + Math.floor(index / 3) * (layout.frameHeight + GRID_GAP),
    w: width,
    h: layout.frameHeight,
  }
}

const covered = computed(() => raw.value.reduce((n, y) => n + (Number.isFinite(y) ? 1 : 0), 0))
const isCovered = computed(() => covered.value === UID_LENGTH)
const progressLabel = computed(() => `${covered.value} / ${UID_LENGTH}`)
const report = computed(() => (currentRound.value ? reportForRound(currentRound.value) : null))
const cheatStats = computed(() => (cheatResult.value ? cheatReport(cheatResult.value) : null))
const visibleRegime = computed(() => (regime.value > 0 ? `规程 0${regime.value}` : ''))
const cardsOverview = computed(() => {
  if (cheatResult.value) {
    return {
      total: cheatResult.value.totalUids,
      lit: cheatResult.value.resonantUids,
      mask: cheatResult.value.initialMask,
    }
  }
  if (currentRound.value) {
    return {
      total: 1 + currentRound.value.sub.length,
      lit: currentRound.value.initialMask.filter(Boolean).length,
      mask: currentRound.value.initialMask,
    }
  }
  return null
})
const batchRoundLabel = computed(() => (batchIndex.value > 100 ? 100 : Math.max(2, batchIndex.value)))

const THEORY_STANDARD_YI = (1 / THEORETICAL_STANDARD_RATE / 1e8).toFixed(1)
const THEORY_CHEAT_PERCENT = (THEORETICAL_CHEAT_RATE * 100).toFixed(2)
const MODE_OPTIONS = [
  {
    level: 0 as const,
    name: '标准',
    probability: `14/15/16位 · 理论≈1/${THEORY_STANDARD_YI}亿 / UID`,
  },
  {
    level: 1 as const,
    name: 'CHEAT I',
    probability: `6/7/8位 · 理论≈${THEORY_CHEAT_PERCENT}% / UID`,
  },
  {
    level: 2 as const,
    name: 'CHEAT II',
    probability: `6/7/8位/99叉 · 理论≈${THEORY_CHEAT_PERCENT}% / UID`,
  },
]
const cheatModes = MODE_OPTIONS.filter((mode) => mode.level > 0)
const standardMode = MODE_OPTIONS[0]
const warningMode = computed(() =>
  cheatWarning.value > 0 ? MODE_OPTIONS.find((mode) => mode.level === cheatWarning.value) : null
)
const hitEvents = computed(
  () => cheatResult.value?.events ?? currentRound.value?.events ?? []
)
const hitDetailTitle = computed(() =>
  hitDetailLevel.value === 0 ? '全部命中元素' : `E${hitDetailLevel.value} 命中元素`
)
const hitGroups = computed(() => {
  const level = hitDetailLevel.value
  if (level === null) return []
  const grouped = new Map<number, Map<number, number>>()
  const uidSets = new Map<number, Set<string>>()
  for (const event of hitEvents.value) {
    if (level > 0 && event.e !== level) continue
    const byElement = grouped.get(event.e) ?? new Map<number, number>()
    byElement.set(event.z, (byElement.get(event.z) ?? 0) + 1)
    grouped.set(event.e, byElement)
    const uids = uidSets.get(event.e) ?? new Set<string>()
    uids.add(event.uid)
    uidSets.set(event.e, uids)
  }
  return [...grouped.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([eventLevel, byElement]) => {
      const items = [...byElement.entries()]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .map(([atomicNumber, count]) => ({
          z: atomicNumber,
          element: ELEMENTS.find((item) => item.z === atomicNumber),
          count,
        }))
      return {
        level: eventLevel,
        uidCount: uidSets.get(eventLevel)?.size ?? 0,
        total: items.reduce((sum, item) => sum + item.count, 0),
        items,
      }
    })
})

function easeInOut(x: number) {
  const t = Math.max(0, Math.min(1, x))
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
}

function easeOutCubic(x: number) {
  return 1 - (1 - Math.max(0, Math.min(1, x))) ** 3
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function smoothSamplesFromRaw(samples: number[]) {
  const out = new Array<number>(samples.length)
  const kernel = [1, 2, 3, 4, 3, 2, 1]
  const sum = kernel.reduce((a, b) => a + b, 0)
  for (let i = 0; i < samples.length; i++) {
    let acc = 0
    let weight = 0
    for (let k = -3; k <= 3; k++) {
      const idx = clamp(i + k, 0, samples.length - 1)
      const w = kernel[k + 3]
      acc += samples[idx] * w
      weight += w
    }
    out[i] = acc / (weight || sum)
  }
  return out
}

function tracePoint(sampleIndex: number, normalizedY: number, offset = 0) {
  return {
    x: stageLayout.traceLeft + (sampleIndex / (UID_LENGTH - 1)) * stageLayout.traceWidth,
    y: stageLayout.traceTop + normalizedY * stageLayout.traceHeight + offset,
  }
}

function setupCanvas() {
  const el = canvas.value
  if (!el) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const width = Math.max(320, el.clientWidth || el.parentElement?.clientWidth || 960)
  el.width = Math.round(width * dpr)
  el.height = Math.round(STAGE_HEIGHT * dpr)
  stageW = width
  stageLayout = computeLayout(width)
  ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function makeSprite(rgb: string) {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 32
  const g = c.getContext('2d')
  if (!g) return c
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  grad.addColorStop(0, `rgba(${rgb},1)`)
  grad.addColorStop(0.18, `rgba(${rgb},0.82)`)
  grad.addColorStop(0.46, `rgba(${rgb},0.26)`)
  grad.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = grad
  g.fillRect(0, 0, 32, 32)
  return c
}

let spriteBase: HTMLCanvasElement | null = null
let spriteCold: HTMLCanvasElement | null = null

function dotSprite(color: string) {
  if (!spriteBase) spriteBase = makeSprite(BASE_RGB)
  if (!spriteCold) spriteCold = makeSprite(COLD_RGB)
  return color === BASE_RGB ? spriteBase : spriteCold
}

function paintDot(
  target: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  color = COLD_RGB
) {
  target.globalAlpha = alpha
  target.drawImage(dotSprite(color), x - radius, y - radius, radius * 2, radius * 2)
}

function drawDot(x: number, y: number, radius: number, alpha: number, color = COLD_RGB) {
  if (!ctx) return
  paintDot(ctx, x, y, radius, alpha, color)
}

function createLayer() {
  const layer = document.createElement('canvas')
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  layer.width = Math.round(stageW * dpr)
  layer.height = Math.round(STAGE_HEIGHT * dpr)
  const layerCtx = layer.getContext('2d')
  if (layerCtx) layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { layer, layerCtx }
}

function drawGuide() {
  if (!ctx) return
  ctx.clearRect(0, 0, stageW, STAGE_HEIGHT)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = 'rgba(46,117,182,0.035)'
  ctx.fillRect(
    stageLayout.traceLeft,
    stageLayout.traceTop,
    stageLayout.traceWidth,
    stageLayout.traceHeight
  )
  ctx.strokeStyle = 'rgba(46,117,182,0.18)'
  ctx.lineWidth = 1
  ctx.strokeRect(
    stageLayout.traceLeft,
    stageLayout.traceTop,
    stageLayout.traceWidth,
    stageLayout.traceHeight
  )
  for (let g = 0; g < 9; g++) {
    const rect = gridRect(g)
    ctx.fillStyle = 'rgba(46,117,182,0.018)'
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h)
    ctx.strokeStyle = 'rgba(46,117,182,0.14)'
    ctx.lineWidth = 1
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h)
  }
}

function drawRawLine() {
  if (!ctx) return
  ctx.save()
  ctx.lineWidth = 1.7
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = `rgb(${BASE_RGB})`
  ctx.beginPath()
  let started = false
  for (let i = 0; i < raw.value.length; i++) {
    const y = raw.value[i]
    if (!Number.isFinite(y)) {
      started = false
      continue
    }
    const point = tracePoint(i, y)
    if (!started) {
      ctx.moveTo(point.x, point.y)
      started = true
    } else {
      ctx.lineTo(point.x, point.y)
    }
  }
  ctx.stroke()
  ctx.restore()
}

function drawLine(values: number[], color = BASE_RGB, width = 1.7) {
  if (!ctx) return
  ctx.save()
  ctx.strokeStyle = `rgb(${color})`
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < values.length; i++) {
    const point = tracePoint(i, values[i])
    if (i === 0) ctx.moveTo(point.x, point.y)
    else ctx.lineTo(point.x, point.y)
  }
  ctx.stroke()
  ctx.restore()
}

function drawSublines(alpha: number) {
  if (!ctx || !gridScene) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.drawImage(gridScene.sublineLayer, 0, 0, stageW, STAGE_HEIGHT)
  ctx.restore()
}

function drawFrameDots(alpha: number) {
  if (!ctx || !gridScene) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.drawImage(gridScene.dotLayer, 0, 0, stageW, STAGE_HEIGHT)
  ctx.restore()
}

function drawFrameLabels() {
  if (!ctx || !gridScene) return
  for (const frame of gridScene.frames) {
    const lines = [frame.indexLabel, frame.feedback, `衍生偏差：${frame.deviation}`]
    ctx.save()
    ctx.font = '500 8px "SFMono-Regular", Consolas, "Microsoft YaHei", monospace'
    ctx.textBaseline = 'top'
    const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 8
    ctx.fillStyle = 'rgba(17, 25, 33, 0.8)'
    ctx.fillRect(frame.x + 5, frame.y + 5, width, 32)
    ctx.fillStyle = '#d7e3f1'
    ctx.fillText(lines[0], frame.x + 9, frame.y + 8)
    ctx.fillText(lines[1], frame.x + 9, frame.y + 17)
    ctx.fillText(lines[2], frame.x + 9, frame.y + 26)
    ctx.restore()
  }
}

function buildSublines(round: RoundResult) {
  return Array.from({ length: 9 }, (_, g) => {
    const sub = round.sub[g]
    const rng = makeRng(hashString(`${sub?.uid ?? round.uid}|subline|${regime.value}`))
    const amplitude = 0.018 + rng() * 0.06
    const phase = rng() * Math.PI * 2
    const phase2 = rng() * Math.PI * 2
    const freq = 1.1 + rng() * 2.2
    const freq2 = 3.2 + rng() * 3.1
    const drift = (rng() * 2 - 1) * 0.022
    return smoothSamples.map((v, i) => {
      const x = i / (UID_LENGTH - 1)
      const wave =
        Math.sin(x * Math.PI * 2 * freq + phase) * 0.68 +
        Math.sin(x * Math.PI * 2 * freq2 + phase2) * 0.32
      return clamp(v + drift + wave * amplitude, 0, 1)
    })
  })
}

function buildGridScene(round: RoundResult) {
  if (!ctx) return
  const sublines = buildSublines(round)
  const targetCount = 96
  const gridBottom = stageLayout.gridTop + stageLayout.gridHeight
  const rng = makeRng(hashString(`${round.uid}|scene|${regime.value}`))
  const frames: LineFrame[] = []
  const particles: Particle[] = []
  const sublineLayer = createLayer()
  const dotLayer = createLayer()
  const dotCols = 40

  if (sublineLayer.layerCtx) {
    const sl = sublineLayer.layerCtx
    sl.globalAlpha = 1
    sl.strokeStyle = `rgb(${COLD_RGB})`
    sl.lineWidth = 0.8
    sl.lineJoin = 'round'
    for (let g = 0; g < 9; g++) {
      sl.beginPath()
      for (let i = 0; i < sublines[g].length; i++) {
        const point = tracePoint(i, sublines[g][i] ?? 0.5)
        if (i === 0) sl.moveTo(point.x, point.y)
        else sl.lineTo(point.x, point.y)
      }
      sl.stroke()
    }
  }

  for (let g = 0; g < 9; g++) {
    const sub = round.sub[g]
    const hit = Boolean(sub && sub.hits.length > 0)
    const color = hit ? BASE_RGB : COLD_RGB
    const subRng = makeRng(hashString(`${sub?.uid ?? round.uid}|dots|${g}`))
    const rect = gridRect(g)
    const points: { x: number; y: number }[] = []
    const dots: { x: number; y: number; lit: boolean }[] = []
    for (let c = 0; c < dotCols; c++) {
      for (let r = 0; r < 10; r++) {
        dots.push({
          x: rect.x + rect.w * 0.08 + (c / (dotCols - 1)) * rect.w * 0.84,
          y: rect.y + rect.h * 0.3 + (r / 9) * rect.h * 0.6,
          lit: subRng() > 0.58,
        })
      }
    }
    const meanDifference =
      sublines[g].reduce(
        (sum, value, index) => sum + Math.abs(value - (smoothSamples[index] ?? 0.5)),
        0
      ) / Math.max(1, sublines[g].length)
    const feedback = sub && sub.hits.length
      ? `反馈：${sub.hits
          .map((z) => ELEMENTS.find((element) => element.z === z)?.symbol ?? z)
          .join('/')}`
      : '无反馈'
    for (let i = 0; i < targetCount; i++) {
      const nx = i / (targetCount - 1)
      const sublineIndex = Math.round(nx * (UID_LENGTH - 1))
      const value = sublines[g][sublineIndex] ?? 0.5
      const target = {
        x: rect.x + rect.w * 0.07 + nx * rect.w * 0.86,
        y: rect.y + rect.h * 0.37 + value * rect.h * 0.48,
      }
      points.push(target)
      const source = tracePoint(sublineIndex, value)
      const angle = rng() * Math.PI * 2
      const radius = 28 + rng() * 120
      particles.push({
        frame: g,
        sx: source.x + rng() * 4 - 2,
        sy: source.y + rng() * 4 - 2,
        fx: clamp(
          source.x + Math.cos(angle) * radius,
          stageLayout.traceLeft,
          stageLayout.gridLeft + stageLayout.gridWidth
        ),
        fy: clamp(source.y + Math.sin(angle) * radius - 10, stageLayout.traceTop, gridBottom),
        tx: target.x,
        ty: target.y,
        color,
        phase: rng() * Math.PI * 2,
        speed: 0.6 + rng() * 1.2,
      })
    }
    frames.push({
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      hit,
      color,
      points,
      dots,
      indexLabel: `${String(g + 1).padStart(3, '0')}号`,
      feedback,
      deviation: Math.max(0, Math.round(meanDifference * 100)),
    })
  }

  if (dotLayer.layerCtx) {
    const dl = dotLayer.layerCtx
    for (const frame of frames) {
      for (const dot of frame.dots) {
        paintDot(dl, dot.x, dot.y, dot.lit ? 1.5 : 1.1, dot.lit ? 0.62 : 0.16, frame.color)
      }
    }
  }

  gridScene = {
    frames,
    particles,
    sublines,
    sublineLayer: sublineLayer.layer,
    dotLayer: dotLayer.layer,
  }
}

function drawParticles(t: number) {
  if (!ctx || !gridScene) return
  for (const p of gridScene.particles) {
    if (t < SMOOTH_DURATION) continue
    let x = p.sx
    let y = p.sy
    let alpha = 0
    if (t < SMOOTH_DURATION + DISSOLVE_DURATION) {
      const k = easeInOut((t - SMOOTH_DURATION) / DISSOLVE_DURATION)
      x = lerp(p.sx, p.fx, k)
      y = lerp(p.sy, p.fy, k)
      alpha = 1
    } else if (t < SMOOTH_DURATION + DISSOLVE_DURATION + FREE_DURATION) {
      const freeT = t - SMOOTH_DURATION - DISSOLVE_DURATION
      x = p.fx + Math.cos(p.phase + freeT * p.speed) * 2
      y = p.fy + Math.sin(p.phase + freeT * p.speed) * 2
      alpha = 0.38
    } else if (t < SMOOTH_DURATION + DISSOLVE_DURATION + FREE_DURATION + REASSEMBLE_DURATION) {
      const k = easeInOut(
        (t - SMOOTH_DURATION - DISSOLVE_DURATION - FREE_DURATION) / REASSEMBLE_DURATION
      )
      // 轻微物理过冲，随后回落到目标格；不使用弹跳缓动。
      const settle = k + 0.03 * Math.sin(Math.PI * k)
      x = lerp(p.fx, p.tx, settle)
      y = lerp(p.fy, p.ty, settle)
      alpha = 0.6 + 0.32 * k
    } else {
      continue
    }
    drawDot(x, y, 2.0, alpha, p.color)
  }
}

function drawFinalFrames(pulse: number) {
  if (!ctx || !gridScene) return
  for (const frame of gridScene.frames) {
    ctx.save()
    ctx.strokeStyle = `rgb(${frame.color})`
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.lineWidth = 1.25
    ctx.globalAlpha = 0.92
    ctx.beginPath()
    for (let i = 0; i < frame.points.length; i++) {
      const point = frame.points[i]
      if (i === 0) ctx.moveTo(point.x, point.y)
      else ctx.lineTo(point.x, point.y)
    }
    ctx.stroke()
    if (pulse > 0.01) {
      ctx.globalAlpha = 0.28 * pulse
      ctx.lineWidth = 3.2
      ctx.stroke()
    }
    ctx.restore()
  }
}

function drawAnimation(t: number) {
  if (!ctx) return
  ctx.clearRect(0, 0, stageW, STAGE_HEIGHT)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  const smoothT = easeInOut(t / SMOOTH_DURATION)
  const mainValues = raw.value.map((v, i) => lerp(v, smoothSamples[i] ?? v, smoothT))
  drawGuide()
  drawFrameDots(0.35 + smoothT * 0.55)
  if (t > 0.2) {
    let subAlpha = smoothT * 0.52
    if (t < SMOOTH_DURATION) {
      // 崩解前一次增亮闪烁。
      const blink = Math.max(0, Math.sin(Math.PI * clamp((t - 0.4) / 0.2, 0, 1)))
      subAlpha += blink * 0.32
    }
    drawSublines(subAlpha)
  }
  drawLine(mainValues)
  drawParticles(t)
  if (t >= TOTAL_DURATION - PULSE_DURATION) {
    const p = Math.max(0, Math.min(1, (t - (TOTAL_DURATION - PULSE_DURATION)) / PULSE_DURATION))
    const pulse = Math.sin(Math.PI * p)
    drawFinalFrames(pulse)
  }
  if (t >= TOTAL_DURATION - 0.01) drawFrameLabels()
  ctx.globalAlpha = 1
}

function drawCurrent() {
  if (stage.value === 'draw') {
    drawGuide()
    drawRawLine()
  } else if (stage.value === 'animate' || stage.value === 'result' || stage.value === 'batch' || stage.value === 'batchDone') {
    drawAnimation(stage.value === 'animate' ? currentT : TOTAL_DURATION)
  }
}

function resize() {
  if (stage.value === 'intro') return
  setupCanvas()
  if (stage.value === 'draw') drawCurrent()
  else if (stage.value === 'result' || stage.value === 'batch' || stage.value === 'batchDone') {
    if (currentRound.value) buildGridScene(currentRound.value)
    drawCurrent()
  } else if (stage.value === 'animate') {
    if (currentRound.value) buildGridScene(currentRound.value)
    drawAnimation(currentT)
  }
}

function pointFromEvent(event: PointerEvent) {
  const el = canvas.value
  if (!el) return null
  const rect = el.getBoundingClientRect()
  const localX = (event.clientX - rect.left - stageLayout.traceLeft) / Math.max(1, stageLayout.traceWidth)
  const localY = (event.clientY - rect.top - stageLayout.traceTop) / Math.max(1, stageLayout.traceHeight)
  return {
    nx: clamp(localX, 0, 1) * UID_LENGTH,
    ny: clamp(localY, 0, 1),
    // 边缘坐标可能因 CSS 小数像素抖动而略微越界。
    inside: localX >= -0.015 && localX <= 1.015 && localY >= -0.02 && localY <= 1.02,
  }
}

function recordSample(nx: number, ny: number) {
  const values = raw.value.slice()
  const last = drawingLast
  const bin = clamp(Math.floor(nx), 0, UID_LENGTH - 1)
  if (!last) {
    values[bin] = ny
  } else {
    const a = clamp(Math.round(last.x), 0, UID_LENGTH - 1)
    const b = bin
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    for (let i = lo; i <= hi; i++) {
      const t = Math.abs(b - a) < 1 ? 1 : (i - a) / (b - a)
      values[i] = lerp(last.y, ny, t)
    }
  }
  raw.value = values
  drawingLast = { x: bin, y: ny }
}

function onPointerDown(event: PointerEvent) {
  if (stage.value !== 'draw') return
  const point = pointFromEvent(event)
  if (!point || !point.inside) return
  event.preventDefault()
  canvas.value?.setPointerCapture?.(event.pointerId)
  raw.value = Array(UID_LENGTH).fill(Number.NaN)
  drawingLast = null
  drawing.value = true
  error.value = ''
  recordSample(point.nx, point.ny)
  drawCurrent()
}

function onPointerMove(event: PointerEvent) {
  if (!drawing.value || stage.value !== 'draw') return
  const point = pointFromEvent(event)
  if (!point) return
  event.preventDefault()
  recordSample(point.nx, point.ny)
  drawCurrent()
}

function onPointerUp(event: PointerEvent) {
  if (!drawing.value) return
  drawing.value = false
  drawingLast = null
  canvas.value?.releasePointerCapture?.(event.pointerId)
}

function onPointerLeave() {
  if (drawing.value) {
    drawing.value = false
    drawingLast = null
  }
}

function clearDrawing() {
  raw.value = Array(UID_LENGTH).fill(Number.NaN)
  drawingLast = null
  error.value = ''
  drawCurrent()
}

function startDraw() {
  error.value = ''
  stage.value = 'draw'
  nextTick(() => {
    setupCanvas()
    drawCurrent()
  })
}

function submit() {
  if (!isCovered.value) {
    error.value = '轨迹未覆盖完整观测窗口'
    return
  }
  const samples = raw.value.map((v) => clamp(v, 0, 1))
  const uid = uidFromSamples(samples)
  let round: RoundResult
  if (regime.value > 0) {
    const cheat = runCheat(uid, regime.value)
    cheatResult.value = cheat
    round = cheat.firstRound
  } else {
    cheatResult.value = null
    round = runNormal(uid)
  }
  currentRound.value = round
  smoothSamples = smoothSamplesFromRaw(samples)
  stage.value = 'animate'
  drawerOpen.value = false
  error.value = ''

  nextTick(() => {
    setupCanvas()
    buildGridScene(round)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishAnimation(true)
      return
    }
    currentT = 0
    animStart = performance.now()
    animating = true
    lastFrameT = -1
    if (!raf) raf = requestAnimationFrame(tick)
  })
}

let lastFrameT = -1

function tick(now: number) {
  if (!animating) return
  const elapsed = (now - animStart) / 1000
  const quantized = Math.floor(elapsed * 60) / 60
  const t = Math.min(TOTAL_DURATION, quantized)
  if (t !== lastFrameT) {
    lastFrameT = t
    currentT = t
    drawAnimation(t)
  }
  if (t < TOTAL_DURATION) {
    raf = requestAnimationFrame(tick)
  } else {
    finishAnimation(false)
  }
}

function finishAnimation(skipped: boolean) {
  animating = false
  if (raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
  currentT = TOTAL_DURATION
  drawAnimation(TOTAL_DURATION)
  stage.value = 'result'
  if (regime.value === 0) {
    applyRoundEvents(currentRound.value, currentRound.value?.codeSet)
    drawerOpen.value = true
  } else {
    drawerOpen.value = true
  }
}

function skipAnimation() {
  if (stage.value !== 'animate') return
  finishAnimation(true)
}

function restartSampling() {
  cancelBatch()
  animating = false
  if (raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
  drawerOpen.value = false
  hitDetailLevel.value = null
  currentRound.value = null
  cheatResult.value = null
  raw.value = Array(UID_LENGTH).fill(Number.NaN)
  smoothSamples = []
  gridScene = null
  currentT = 0
  error.value = ''
  stage.value = 'draw'
  nextTick(() => {
    setupCanvas()
    drawCurrent()
  })
}

function onRestart() {
  cheatWarning.value = 0
  restartSampling()
}

function enterMode(level: 0 | 1 | 2) {
  cheatWarning.value = 0
  regime.value = level
  restartSampling()
}

function showCheatWarning(level: 1 | 2) {
  cheatWarning.value = level
}

function openHitDetails(level = 0) {
  hitDetailLevel.value = level
}

function startBatch() {
  if (!cheatResult.value || regime.value === 0) return
  drawerOpen.value = false
  stage.value = 'batch'
  const first = cheatResult.value.rounds[0]
  batchIndex.value = 2
  batchStats.total = cheatResult.value.factor + 1
  batchStats.resonant = first.resonantUids
  batchStats.yuneng = first.yunengUids
  batchStats.eCounts = new Array(13).fill(0)
  first.eCounts.forEach((count, e) => {
    if (e >= 1) batchStats.eCounts[e] += count
  })
  cancelBatch()
  batchTimer = window.setInterval(() => {
    const result = cheatResult.value
    if (!result) return finishBatch()
    const record = result.rounds[batchIndex.value - 1]
    if (!record) return finishBatch()
    batchStats.total += result.factor + 1
    batchStats.resonant += record.resonantUids
    batchStats.yuneng += record.yunengUids
    record.eCounts.forEach((count, e) => {
      if (e >= 1) batchStats.eCounts[e] += count
    })
    batchIndex.value += 1
    if (batchIndex.value > 100) finishBatch()
  }, 36)
}

function cancelBatch() {
  if (batchTimer) {
    window.clearInterval(batchTimer)
    batchTimer = 0
  }
}

function finishBatch() {
  cancelBatch()
  batchIndex.value = 101
  const result = cheatResult.value
  if (!result) return
  applyRoundEvents({ events: result.events } as never, result.firstRound.codeSet)
  // apply all rounds explicitly; the event list is the complete batch
  stage.value = 'batchDone'
  drawerOpen.value = false
}

function applyRoundEvents(round: RoundResult | null | undefined, codeSet: ElementCodeSet | undefined) {
  if (!round) return
  for (const event of round.events || []) {
    const current = cardStats[event.z] ?? { count: 0, maxE: 0, history: [] }
    current.count += 1
    current.maxE = Math.max(current.maxE, event.e)
    current.history.unshift({ round: event.round, source: event.source, e: event.e })
    current.history = current.history.slice(0, 8)
    cardStats[event.z] = current
  }
  saveCardStats()
}

function loadCardStats() {
  if (typeof window === 'undefined') return
  try {
    const rawValue = localStorage.getItem(CARD_KEY)
    if (!rawValue) return
    const parsed = JSON.parse(rawValue) as Record<string, CardStat>
    for (const el of ELEMENTS) {
      const stat = parsed[String(el.z)]
      if (stat) cardStats[el.z] = stat
    }
  } catch {
    /* ignore broken local state */
  }
}

function saveCardStats() {
  try {
    localStorage.setItem(CARD_KEY, JSON.stringify(cardStats))
  } catch {
    /* storage may be unavailable */
  }
}

function clearCards() {
  for (const el of ELEMENTS) delete cardStats[el.z]
  try {
    localStorage.removeItem(CARD_KEY)
  } catch {
    /* ignore */
  }
}

onMounted(() => {
  const params = new URLSearchParams(window.location.search)
  const value = Number(params.get('regime'))
  if (value === 1 || value === 2) regime.value = value
  else if (params.get('cheat') === '2') regime.value = 2
  else if (params.get('cheat') === '1') regime.value = 1
  loadCardStats()
  window.addEventListener('resize', resize)
})

onBeforeUnmount(() => {
  cancelBatch()
  if (raf) cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
})
</script>

<template>
  <div class="sc-game">
    <div class="sc-toolbar">
      <div class="sc-toolbar__buttons">
        <button class="sc-topbtn sc-topbtn--restart" type="button" @click="onRestart">
          重新采样
        </button>
        <button
          v-for="mode in cheatModes"
          :key="mode.level"
          class="sc-topbtn sc-topbtn--cheat"
          :class="{ 'is-active': regime === mode.level }"
          type="button"
          @click="showCheatWarning(mode.level)"
          @dblclick.prevent="enterMode(mode.level)"
        >
          <strong>{{ mode.name }}</strong>
          <span>{{ mode.probability }}</span>
        </button>
        <button
          class="sc-topbtn"
          :class="{ 'is-active': regime === 0 }"
          type="button"
          @click="enterMode(0)"
        >
          <strong>{{ standardMode.name }}</strong>
          <span>{{ standardMode.probability }}</span>
        </button>
      </div>
      <p class="sc-toolbar__note">
        理论按当前分段码长（14/15/16 或 6/7/8 位）、均匀 UID 名义值计算；实际以抽样为准。
      </p>
      <div
        v-if="warningMode"
        class="sc-cheat-warning"
        role="dialog"
        aria-modal="false"
        :aria-label="`${warningMode.name} 提示`"
      >
        <button class="sc-cheat-warning__close" type="button" aria-label="关闭提示" @click="cheatWarning = 0">×</button>
        <p class="sc-cheat-warning__title">此为概率升级模式</p>
        <p class="sc-cheat-warning__text">
          {{ warningMode.name }}：元素码匹配 {{ warningMode.level === 2 ? '6/7/8 位，衍生因子 99' : '6/7/8 位，衍生因子 9' }}，理论基础共振约 {{ THEORY_CHEAT_PERCENT }}% / UID。不是标准筛查。
        </p>
        <p class="sc-cheat-warning__hint">
          请<strong>双击</strong>顶部 <strong>{{ warningMode.name }}</strong> 框进入。
        </p>
      </div>
    </div>

    <section v-if="stage === 'intro'" class="sc-intro">
      <p class="sc-kicker">SPECTRUM SCREENING TERMINAL · {{ visibleRegime || 'STANDARD' }}</p>
      <h2>让仪器读你的 CMC。</h2>
      <p class="sc-lead">画一条从左到右、贯穿顶部高亮采样带的轨迹。</p>
      <p class="sc-lead sc-lead--small">
        1014 个原始采样点会组成你的 UID；平滑只用于显示，不用于鉴定。沿着观测带画，不必抬起笔。
      </p>
      <div class="sc-intro__actions">
        <button class="sc-btn sc-btn--primary" type="button" @click="startDraw">进入采样</button>
      </div>
      <p class="sc-note">不需要设备；检测结果只在本页产生。仪器对“没有匹配”的判词是：频段孤儿化。</p>
    </section>

    <section v-else class="sc-workspace">
      <div class="sc-stage-wrap" :class="{ 'is-drawing': stage === 'draw' }">
        <div class="sc-stage">
          <canvas
            ref="canvas"
            aria-label="CMC 轨迹采样与衍生线段显示"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerUp"
            @pointerleave="onPointerLeave"
          />
          <div class="sc-sample-outline" :class="{ 'is-active': stage === 'draw' }" />
          <span v-if="stage !== 'animate'" class="sc-sample-label">在这里画</span>
          <button
            v-if="stage === 'animate'"
            class="sc-skip"
            type="button"
            aria-label="跳过动画"
            title="跳过动画"
            @click="skipAnimation"
          >
            »
          </button>
        </div>
        <div v-if="stage === 'draw'" class="sc-draw-bar">
          <span class="sc-draw-progress">采样覆盖：{{ progressLabel }}</span>
          <div class="sc-draw-actions">
            <button class="sc-btn" type="button" @click="clearDrawing">重画</button>
            <button class="sc-btn sc-btn--primary" type="button" @click="submit">
              提交鉴定
            </button>
          </div>
        </div>
        <p v-if="error" class="sc-error" role="alert">{{ error }}</p>
        <p v-if="stage === 'draw'" class="sc-draw-hint">
          在顶部高亮采样带内从左边界画到右边界；不要回退。
        </p>
      </div>

      <section v-if="stage === 'result' && regime === 0" class="sc-result">
        <div class="sc-result-head">
          <p class="sc-kicker">鉴定完成 · 原始 UID 已封存</p>
          <h2>CMC 频谱鉴定</h2>
        </div>

        <ScreeningChain :chain="currentRound?.chain" :factor="9" />

        <div v-if="report" class="sc-report sc-report--clickable" @click="openHitDetails(0)">
          <p v-for="line in report.lines" :key="line" class="sc-report__line">{{ line }}</p>
          <p v-if="report.civilian" class="sc-report__coda">平民的CMC并非不存在，而是频段孤儿化。</p>
          <p class="sc-report__hint">点击本区域查看命中的元素。</p>
        </div>

        <ScreeningCards
          :stats="cardStats"
          :code-set="currentRound?.codeSet"
          :overview-data="cardsOverview"
          @clear="clearCards"
        />
      </section>

      <section v-if="stage === 'result' && regime > 0" class="sc-result">
        <div class="sc-result-head">
          <p class="sc-kicker">规程 0{{ regime }} · 第 1 轮送筛完成</p>
          <h2>批量演算待续</h2>
        </div>
        <ScreeningChain :chain="currentRound?.chain" :factor="regime === 2 ? 99 : 9" />
        <div class="sc-batch-cta">
          <p>第 1 轮已按规程完成；剩余 99 轮进入批量视图，不再播放粒子。</p>
          <button class="sc-btn sc-btn--primary" type="button" @click="startBatch">
            继续批量演算 · 99 轮
          </button>
        </div>
      </section>

      <section v-if="stage === 'batch'" class="sc-batch" aria-live="polite">
        <p class="sc-kicker">BATCH SCREENING · REGIME 0{{ regime }}</p>
        <h2>第 {{ batchRoundLabel }} 轮送筛中</h2>
        <div class="sc-batch__progress"><i :style="{ width: `${Math.min(100, (batchIndex - 1))}%` }" /></div>
        <dl class="sc-batch__stats">
          <div><dt>已送筛</dt><dd>{{ batchStats.total }}</dd></div>
          <div><dt>共振</dt><dd>{{ batchStats.resonant }}</dd></div>
          <div><dt>驭能</dt><dd>{{ batchStats.yuneng }}</dd></div>
          <div><dt>轮次</dt><dd>{{ batchRoundLabel }} / 100</dd></div>
        </dl>
        <div class="sc-batch__e" aria-label="实时 E 级分布">
          <span v-for="e in 12" :key="e"><i>E{{ e }}</i><b>{{ batchStats.eCounts[e] }}</b></span>
        </div>
      </section>

      <section v-if="stage === 'batchDone'" class="sc-result">
        <div class="sc-result-head">
          <p class="sc-kicker">BATCH SCREENING COMPLETE · REGIME 0{{ regime }}</p>
          <h2>统计结论</h2>
        </div>
        <div v-if="cheatStats" class="sc-freq" @click="openHitDetails(0)">
          <div>
            <span>实证频率</span>
            <strong>{{ cheatStats.frequency.toFixed(2) }}%</strong>
            <small>{{ cheatStats.resonant }} / {{ cheatStats.total }}</small>
          </div>
          <div>
            <span>理论频率</span>
            <strong>≈ {{ THEORY_CHEAT_PERCENT }}%</strong>
            <small>基于均匀随机 UID</small>
          </div>
        </div>
        <div v-if="cheatStats" class="sc-report sc-report--clickable" @click="openHitDetails(0)">
          <p class="sc-report__line">
            送筛{{ cheatStats.total }}例，共振{{ cheatStats.resonant }}例，频率{{ cheatStats.frequency.toFixed(2) }}%。理论值约{{ THEORY_CHEAT_PERCENT }}%。
          </p>
          <p class="sc-report__line">E 级分布（按命中 UID 计，含子代）：{{ cheatStats.eParts.join(' ') || '无命中' }}</p>
          <p class="sc-report__line">驭能命中：{{ cheatStats.yuneng }} 例</p>
          <p v-if="regime === 2" class="sc-report__line">
            E3 {{ cheatStats.eCounts[3] }} 例 · 驭能命中 {{ cheatStats.yuneng }} 例（并列档位）
          </p>
          <p class="sc-report__small">理论频率基于均匀随机UID，不隐藏偏差。</p>
          <p class="sc-report__hint">点击本区域查看命中的元素；点击 E 级可按层筛选。</p>
          <dl v-if="regime === 2" class="sc-e-table">
            <div
              v-for="e in 12"
              :key="e"
              class="sc-e-table__cell"
              role="button"
              tabindex="0"
              @click.stop="openHitDetails(e)"
            >
              <dt>E{{ e }}</dt>
              <dd>{{ cheatStats.eCounts[e] }}</dd>
            </div>
          </dl>
        </div>
        <ScreeningCards
          :stats="cardStats"
          :code-set="cheatResult?.firstRound.codeSet"
          :overview-data="cardsOverview"
          @clear="clearCards"
        />
      </section>
    </section>

    <ScreeningDrawer
      v-if="currentRound"
      :open="drawerOpen"
      :round="currentRound"
      :regime="regime"
      @close="drawerOpen = false"
    />

    <div
      v-if="hitDetailLevel !== null"
      class="sc-hit-modal"
      role="dialog"
      aria-modal="true"
      aria-label="命中元素"
      @click.self="hitDetailLevel = null"
    >
      <div class="sc-hit-modal__panel">
        <button class="sc-hit-modal__close" type="button" aria-label="关闭命中元素" @click="hitDetailLevel = null">×</button>
        <p class="sc-hit-modal__kicker">HIT ELEMENTS</p>
        <h3>{{ hitDetailTitle }}</h3>
        <p class="sc-hit-modal__lead">按元素汇总本次命中项；同一 UID 可同时命中多个元素，E 级 UID 计数与元素命中项数可能不同。</p>
        <div v-if="hitGroups.length" class="sc-hit-modal__groups">
          <section v-for="group in hitGroups" :key="group.level">
            <h4>
              E{{ group.level }}
              <small>{{ group.uidCount }} UID · {{ group.total }} 项</small>
            </h4>
            <ul>
              <li v-for="item in group.items" :key="item.z">
                <span>
                  {{ String(item.z).padStart(3, '0') }} · {{ item.element?.name ?? item.z }}
                  <small>{{ item.element?.symbol }}</small>
                </span>
                <b>×{{ item.count }}</b>
              </li>
            </ul>
          </section>
        </div>
        <p v-else class="sc-hit-modal__empty">本次没有元素命中。</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sc-game {
  max-width: 1180px;
  margin: 0 auto;
  padding: 28px 28px 80px;
}

.sc-toolbar {
  position: sticky;
  top: 0;
  z-index: 40;
  padding: 10px 0 12px;
  border-bottom: 1px solid var(--line);
  background: var(--bg);
}

.sc-toolbar__buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 8px;
}

.sc-topbtn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 4px;
  min-height: 42px;
  padding: 7px 12px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--ink-2);
  text-align: left;
  cursor: pointer;
  user-select: none;
}

.sc-topbtn strong {
  color: var(--ink);
  font: 600 10px/1.1 var(--mono);
  letter-spacing: 0.08em;
}

.sc-topbtn span {
  color: var(--ink-3);
  font: 400 8px/1.3 var(--mono);
  letter-spacing: 0.02em;
}

.sc-topbtn--restart {
  align-items: center;
  padding: 10px 16px;
  color: var(--ink);
  font: 500 10px/1.2 var(--mono);
  letter-spacing: 0.08em;
}

.sc-topbtn--cheat {
  border-style: dashed;
  border-color: var(--line-3);
}

.sc-topbtn:hover,
.sc-topbtn:focus-visible,
.sc-topbtn.is-active {
  border-color: var(--brand);
  background: var(--brand-wash);
  color: var(--brand-ink);
  outline: none;
}

.sc-topbtn.is-active strong {
  color: var(--brand-ink);
}

.sc-toolbar__note {
  margin: 8px 0 0;
  color: var(--ink-3);
  font: 400 8px/1.5 var(--mono);
  letter-spacing: 0.02em;
}

.sc-cheat-warning {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 60;
  width: min(470px, calc(100vw - 32px));
  padding: 14px 16px;
  border: 1px solid var(--brand);
  background: var(--surface);
  box-shadow: var(--shadow-3);
}

.sc-cheat-warning__close {
  position: absolute;
  top: 5px;
  right: 9px;
  width: 24px;
  height: 24px;
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font: 20px/1 var(--mono);
  cursor: pointer;
}

.sc-cheat-warning__title {
  margin: 0 0 8px;
  color: var(--ink);
  font: 600 14px/1.3 var(--serif);
  letter-spacing: 0.04em;
}

.sc-cheat-warning__text,
.sc-cheat-warning__hint {
  margin: 0 0 8px;
  color: var(--ink-2);
  font: 400 10px/1.7 var(--mono);
}

.sc-cheat-warning__hint {
  margin-bottom: 0;
  color: var(--brand-ink);
}

.sc-sample-outline {
  position: absolute;
  top: 24px;
  left: 18px;
  right: 18px;
  height: 110px;
  z-index: 2;
  border: 1px solid rgba(94, 164, 212, 0.5);
  box-shadow: inset 0 0 22px rgba(94, 164, 212, 0.08);
  pointer-events: none;
}

.sc-sample-outline.is-active {
  border-color: var(--brand);
  box-shadow:
    inset 0 0 28px rgba(46, 117, 182, 0.14),
    0 0 18px rgba(46, 117, 182, 0.2);
}

.sc-sample-label {
  position: absolute;
  top: 29px;
  left: 27px;
  z-index: 3;
  padding: 3px 6px;
  border: 1px solid rgba(94, 164, 212, 0.4);
  background: rgba(12, 18, 26, 0.74);
  color: #d7e3f1;
  font: 500 8.5px/1.2 var(--mono);
  letter-spacing: 0.08em;
  pointer-events: none;
}

.sc-intro {
  max-width: 680px;
  margin: 60px auto 0;
  padding: 30px 0;
}

.sc-kicker {
  margin: 0 0 12px;
  color: var(--brand-ink);
  font: 500 9.5px/1.5 var(--mono);
  letter-spacing: 0.16em;
}

.sc-intro h2,
.sc-result-head h2,
.sc-batch h2 {
  margin: 0;
  font: 600 clamp(30px, 5vw, 46px) / 1.25 var(--serif);
  letter-spacing: 0.08em;
  color: var(--ink);
}

.sc-lead {
  margin: 22px 0 0;
  color: var(--ink);
  font: 400 18px/1.8 var(--serif);
}

.sc-lead--small {
  color: var(--ink-2);
  font-size: 14px;
  line-height: 1.9;
}

.sc-note {
  margin: 34px 0 0;
  padding-top: 18px;
  border-top: 1px solid var(--line);
  color: var(--ink-3);
  font: 400 10px/1.8 var(--mono);
}

.sc-intro__actions {
  margin-top: 28px;
}

.sc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 16px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--ink-2);
  font: 500 10px/1 var(--mono);
  letter-spacing: 0.08em;
  cursor: pointer;
}

.sc-btn:hover,
.sc-btn:focus-visible {
  border-color: var(--brand);
  color: var(--brand-ink);
  outline: none;
}

.sc-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.sc-btn--primary {
  border-color: var(--brand);
  background: var(--brand);
  color: #fff;
}

.sc-btn--primary:hover,
.sc-btn--primary:focus-visible {
  background: var(--brand-ink);
  color: #fff;
}

.sc-workspace {
  margin-top: 22px;
}

.sc-stage-wrap {
  border: 1px solid var(--line);
  background: var(--surface-2);
}

.sc-stage {
  position: relative;
  width: 100%;
  height: 640px;
  background: var(--surface);
  overflow: hidden;
}

.sc-stage canvas {
  display: block;
  width: 100%;
  height: 640px;
  touch-action: none;
}

.sc-stage-wrap.is-drawing .sc-stage canvas {
  cursor: crosshair;
}

.sc-skip {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 2;
  width: 30px;
  height: 30px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  color: var(--ink-2);
  font: 600 16px/1 var(--mono);
  cursor: pointer;
  opacity: 0.7;
}

.sc-skip:hover,
.sc-skip:focus-visible {
  border-color: var(--brand);
  color: var(--brand-ink);
  opacity: 1;
  outline: none;
}

.sc-draw-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 12px 16px;
  border-top: 1px solid var(--line);
}

.sc-draw-progress,
.sc-draw-hint {
  color: var(--ink-3);
  font: 400 10px/1.6 var(--mono);
  letter-spacing: 0.02em;
}

.sc-draw-hint {
  margin: 0;
  padding: 0 16px 12px;
}

.sc-draw-actions {
  display: flex;
  gap: 8px;
}

.sc-error {
  margin: 0;
  padding: 9px 16px;
  border-top: 1px solid color-mix(in srgb, var(--alert) 55%, var(--line));
  background: var(--alert-wash);
  color: var(--ink);
  font: 400 11px/1.6 var(--mono);
}

.sc-result,
.sc-batch {
  margin-top: 34px;
}

.sc-result-head {
  margin-bottom: 22px;
}

.sc-report {
  margin: 20px 0 0;
  padding: 18px 20px;
  border: 1px solid var(--line);
  background: var(--surface-2);
}

.sc-report--clickable {
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease;
}

.sc-report--clickable:hover,
.sc-report--clickable:focus-visible {
  border-color: var(--brand);
}

.sc-report__line {
  margin: 0 0 8px;
  color: var(--ink);
  font: 400 12px/1.8 var(--mono);
}

.sc-report__small {
  margin: 10px 0 0;
  color: var(--ink-3);
  font: 400 9px/1.6 var(--mono);
}

.sc-report__coda {
  margin: 18px 0 0;
  padding-top: 14px;
  border-top: 1px solid var(--line-2);
  color: var(--ink);
  font: 400 14px/1.8 var(--serif);
}

.sc-report__hint {
  margin: 14px 0 0;
  padding-top: 10px;
  border-top: 1px dashed var(--line-2);
  color: var(--brand-ink);
  font: 400 9px/1.6 var(--mono);
  letter-spacing: 0.03em;
}

.sc-result-actions {
  margin-top: 24px;
}

.sc-batch-cta {
  padding: 18px 20px;
  border: 1px solid var(--line);
  background: var(--surface-2);
}

.sc-batch-cta p {
  margin: 0 0 14px;
  color: var(--ink-2);
  font: 400 11px/1.7 var(--mono);
}

.sc-batch__progress {
  height: 3px;
  margin: 22px 0;
  background: var(--line-2);
}

.sc-batch__progress i {
  display: block;
  height: 100%;
  background: var(--brand);
}

.sc-batch__stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
}

.sc-batch__stats div {
  padding: 12px;
  border: 1px solid var(--line);
  background: var(--surface-2);
}

.sc-batch__stats dt,
.sc-e-table dt {
  color: var(--ink-3);
  font: 400 9px/1.4 var(--mono);
}

.sc-batch__stats dd {
  margin: 6px 0 0;
  color: var(--ink);
  font: 500 18px/1 var(--mono);
}

.sc-batch__e {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 4px;
  margin-top: 12px;
}

.sc-batch__e span {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 5px 6px;
  border: 1px solid var(--line-2);
  color: var(--ink-3);
  font: 400 8.5px/1 var(--mono);
}

.sc-batch__e i {
  font-style: normal;
}

.sc-batch__e b {
  color: var(--ink);
  font-weight: 500;
}

.sc-freq {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin: 0 0 16px;
  cursor: pointer;
}

.sc-freq div {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  background: var(--surface-2);
}

.sc-freq span {
  color: var(--ink-3);
  font: 400 9px/1 var(--mono);
  letter-spacing: 0.06em;
}

.sc-freq strong {
  color: var(--ink);
  font: 500 24px/1 var(--mono);
}

.sc-freq small {
  color: var(--ink-3);
  font: 400 8.5px/1.4 var(--mono);
}

.sc-e-table {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
  margin: 16px 0 0;
}

.sc-e-table div {
  padding: 7px 8px;
  border: 1px solid var(--line-2);
}

.sc-e-table__cell {
  cursor: pointer;
}

.sc-e-table__cell:hover,
.sc-e-table__cell:focus-visible {
  border-color: var(--brand) !important;
  background: var(--brand-wash);
  outline: none;
}

.sc-e-table dd {
  margin: 5px 0 0;
  color: var(--ink);
  font: 500 12px/1 var(--mono);
}

.sc-hit-modal {
  position: fixed;
  inset: 0;
  z-index: 480;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(5, 10, 16, 0.66);
}

.sc-hit-modal__panel {
  position: relative;
  width: min(620px, 100%);
  max-height: 88vh;
  overflow: auto;
  padding: 24px;
  border: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow-3);
}

.sc-hit-modal__close {
  position: absolute;
  top: 10px;
  right: 12px;
  width: 28px;
  height: 28px;
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font: 22px/1 var(--mono);
  cursor: pointer;
}

.sc-hit-modal__kicker {
  margin: 0 0 8px;
  color: var(--ink-3);
  font: 500 8.5px/1 var(--mono);
  letter-spacing: 0.14em;
}

.sc-hit-modal__panel h3 {
  margin: 0;
  color: var(--ink);
  font: 600 24px/1.3 var(--serif);
  letter-spacing: 0.04em;
}

.sc-hit-modal__lead {
  margin: 12px 0 18px;
  color: var(--ink-2);
  font: 400 10px/1.7 var(--mono);
}

.sc-hit-modal__groups section {
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px solid var(--line-2);
}

.sc-hit-modal__groups h4 {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 8px;
  color: var(--brand-ink);
  font: 600 13px/1 var(--mono);
}

.sc-hit-modal__groups h4 small {
  color: var(--ink-3);
  font: 400 8.5px/1 var(--mono);
}

.sc-hit-modal__groups ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.sc-hit-modal__groups li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 7px 0;
  border-bottom: 1px solid var(--line-2);
  color: var(--ink);
  font: 400 11px/1.5 var(--mono);
}

.sc-hit-modal__groups li span small {
  margin-left: 6px;
  color: var(--ink-3);
  font-size: 9px;
}

.sc-hit-modal__groups li b {
  color: var(--brand-ink);
  font: 500 11px/1 var(--mono);
}

.sc-hit-modal__empty {
  margin: 18px 0 0;
  color: var(--ink-3);
  font: 400 11px/1.7 var(--mono);
}

@media (max-width: 720px) {
  .sc-game {
    padding: 20px 16px 60px;
  }
  .sc-toolbar {
    padding-top: 6px;
  }
  .sc-toolbar__buttons {
    gap: 6px;
  }
  .sc-topbtn {
    min-height: 40px;
    padding: 6px 9px;
  }
  .sc-topbtn span {
    font-size: 7.5px;
  }
  .sc-cheat-warning {
    top: calc(100% + 6px);
    right: -2px;
  }
  .sc-sample-label {
    top: 28px;
    left: 25px;
  }
  .sc-intro {
    margin-top: 30px;
  }
  .sc-stage,
  .sc-stage canvas {
    height: 640px;
  }
  .sc-draw-bar {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }
  .sc-draw-actions {
    width: 100%;
  }
  .sc-draw-actions .sc-btn {
    flex: 1;
  }
  .sc-batch__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sc-e-table {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .sc-batch__e {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .sc-freq {
    grid-template-columns: 1fr;
  }
}
</style>
