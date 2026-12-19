<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter, withBase } from 'vitepress'

/**
 * 站内页面切换的粒子遮罩转场。
 *
 * 仅在 VitePress 路由变化时播放；首屏、入站欢迎/签收层、hash 锚点和
 * prefers-reduced-motion 都不播放。图形是沿固定路径采样的粒子
 * （Canvas 2D），不使用图片或视频。
 */

interface BaseParticle {
  x: number
  y: number
  alpha: number
  sigma: number
}

interface LineParticle extends BaseParticle {
  /** 从中心到端点的归一化距离，用于中心向外展开。 */
  center: number
}

interface ArcParticle extends BaseParticle {
  angle: number
}

interface RayParticle extends BaseParticle {
  t: number
}

interface ParticleSet {
  vertical: LineParticle[]
  diagonal: LineParticle[]
  arc: ArcParticle[]
  ray: RayParticle[]
  center: BaseParticle[]
}

const CENTER_X = 450
const CENTER_Y = 340
const SCALE = 3.4
const CROSS_UP = 68
const CROSS_DOWN = 136
const DIAG_HALF = 68
const DIAG_ANGLE = (19 * Math.PI) / 180
const ARC_RADIUS = 29
const ARC_SWEEP = 270
const RAY_LENGTH = 60
const RAY_ANGLE = (-39 * Math.PI) / 180
const RENDER_SIZE = 1200
const MAX_LINE_RADIUS = 470

const FADE_IN = 0.22
const CROSS_START = 0.08
const CROSS_DURATION = 0.4
const ARC_START = 0.32
const ARC_DURATION = 0.63
const RAY_START = 0.86
const RAY_DURATION = 0.38
const HOLD_END = 1.45
const FADE_OUT = 0.38
const MAX_HOLD = 2.8

const overlay = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const visible = ref(false)
const router = useRouter()

let particles: ParticleSet | null = null
let sprite: HTMLCanvasElement | null = null
let lineLayer: HTMLCanvasElement | null = null
let arcLayer: HTMLCanvasElement | null = null
let centerLayer: HTMLCanvasElement | null = null
let active = false
let routeReady = false
let startAt = 0
let fadeAt: number | null = null
let raf = 0
let prewarm = 0

function clamp(value: number, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value))
}

function smoothstep(a: number, b: number, x: number) {
  if (a === b) return x < a ? 0 : 1
  return clamp((x - a) / (b - a)) ** 2 * (3 - 2 * clamp((x - a) / (b - a)))
}

function easeOutCubic(x: number) {
  return 1 - (1 - clamp(x)) ** 3
}

function easeInOutCubic(x: number) {
  const t = clamp(x)
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gaussian(random: () => number) {
  let u = 0
  let v = 0
  while (u === 0) u = random()
  while (v === 0) v = random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function side(rngValue: () => number) {
  const choices = [0.68, 0.82, 0.98, 1.16, 1.36]
  return choices[Math.floor(rngValue() * choices.length)]
}

function toScreen(x: number, y: number) {
  return [CENTER_X + x * SCALE, CENTER_Y - y * SCALE] as const
}

function sampleLine(
  p0: [number, number],
  p1: [number, number],
  count: number,
  width: number,
  random: () => number
): LineParticle[] {
  const out: LineParticle[] = []
  const dx = p1[0] - p0[0]
  const dy = p1[1] - p0[1]
  const length = Math.hypot(dx, dy)
  const nx = -dy / length
  const ny = dx / length
  for (let i = 0; i < count; i++) {
    const t = random()
    const fade = smoothstep(0, 0.17, t) * smoothstep(0, 0.17, 1 - t)
    const lateral = gaussian(random) * width * (0.18 + 0.82 * fade)
    const x = p0[0] + dx * t + nx * lateral
    const y = p0[1] + dy * t + ny * lateral
    const [sx, sy] = toScreen(x, y)
    out.push({
      x: sx,
      y: sy,
      alpha: Math.max(0.015, fade ** 1.25),
      sigma: side(random),
      center: Math.abs(t - 0.5) * 2,
    })
  }
  return out
}

function sampleArc(count: number, width: number, random: () => number): ArcParticle[] {
  const out: ArcParticle[] = []
  for (let i = 0; i < count; i++) {
    const angle = random() * ARC_SWEEP
    const radius = ARC_RADIUS + gaussian(random) * width
    const rad = (angle * Math.PI) / 180
    const [sx, sy] = toScreen(Math.cos(rad) * radius, Math.sin(rad) * radius)
    const fade = smoothstep(0, 10, angle) * smoothstep(0, 8, ARC_SWEEP - angle)
    out.push({
      x: sx,
      y: sy,
      alpha: Math.max(0.015, fade ** 0.9),
      sigma: side(random),
      angle,
    })
  }
  return out
}

function sampleRay(count: number, width: number, random: () => number): RayParticle[] {
  const out: RayParticle[] = []
  const ux = Math.cos(RAY_ANGLE)
  const uy = Math.sin(RAY_ANGLE)
  const nx = -uy
  const ny = ux
  for (let i = 0; i < count; i++) {
    const t = random()
    const lateral = gaussian(random) * width
    const [sx, sy] = toScreen(
      ux * RAY_LENGTH * t + nx * lateral,
      uy * RAY_LENGTH * t + ny * lateral
    )
    const fade = smoothstep(0, 0.08, t) * smoothstep(0, 0.06, 1 - t)
    out.push({
      x: sx,
      y: sy,
      alpha: Math.max(0.02, fade),
      sigma: side(random),
      t,
    })
  }
  return out
}

function buildParticles(): ParticleSet {
  const density = typeof window !== 'undefined' && window.innerWidth < 720 ? 0.62 : 1
  const count = (n: number) => Math.max(1, Math.round(n * density))
  const random = rng(20261216)

  const vertical = sampleLine([0, CROSS_UP], [0, -CROSS_DOWN], count(3000), 1.5, random)
  const diagonal = sampleLine(
    [-DIAG_HALF * Math.cos(DIAG_ANGLE), -DIAG_HALF * Math.sin(DIAG_ANGLE)],
    [DIAG_HALF * Math.cos(DIAG_ANGLE), DIAG_HALF * Math.sin(DIAG_ANGLE)],
    count(2400),
    1.4,
    random
  )
  const arc = sampleArc(count(2400), 1.3, random)
  const ray = sampleRay(count(1000), 1.4, random)

  const centerRandom = rng(20261216 + 17)
  const center: BaseParticle[] = []
  for (let i = 0; i < count(280); i++) {
    const radius = Math.abs(gaussian(centerRandom) * 3)
    const ang = centerRandom() * Math.PI * 2
    const [sx, sy] = toScreen(Math.cos(ang) * radius, Math.sin(ang) * radius)
    center.push({
      x: sx,
      y: sy,
      alpha: 0.45 + centerRandom() * 0.55,
      sigma: [0.6, 0.8, 1.0][Math.floor(centerRandom() * 3)],
    })
  }

  return { vertical, diagonal, arc, ray, center }
}

function buildSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')
  if (!ctx) return c
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.14, 'rgba(255,255,255,0.95)')
  gradient.addColorStop(0.32, 'rgba(255,255,255,0.5)')
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.12)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  return c
}

function sizeCanvas() {
  const c = canvas.value
  if (!c) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const vw = window.innerWidth
  const vh = window.innerHeight
  c.width = Math.round(vw * dpr)
  c.height = Math.round(vh * dpr)
  c.style.width = `${vw}px`
  c.style.height = `${vh}px`
  const ctx = c.getContext('2d')
  if (!ctx) return
  const target = Math.min(vw, vh) * 0.88
  const scale = target / 900
  const ox = (vw - target) / 2
  const oy = (vh - target) / 2
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy)
}

function drawParticle(
  ctx: CanvasRenderingContext2D,
  p: BaseParticle,
  strength: number,
  reveal = 1
) {
  if (reveal <= 0) return
  const alpha = Math.min(1, p.alpha * strength * reveal)
  if (alpha <= 0.002) return
  const size = p.sigma * 6.5
  ctx.globalAlpha = alpha
  ctx.drawImage(sprite!, p.x - size / 2, p.y - size / 2, size, size)
}

function makeLayer(drawLayer: (ctx: CanvasRenderingContext2D) => void) {
  const layer = document.createElement('canvas')
  layer.width = RENDER_SIZE
  layer.height = RENDER_SIZE
  const ctx = layer.getContext('2d')
  if (!ctx) return layer
  ctx.setTransform(RENDER_SIZE / 900, 0, 0, RENDER_SIZE / 900, 0, 0)
  ctx.globalCompositeOperation = 'lighter'
  drawLayer(ctx)
  return layer
}

function prepare() {
  if (!particles) particles = buildParticles()
  if (!sprite) sprite = buildSprite()
  if (lineLayer && arcLayer && centerLayer) return

  lineLayer = makeLayer((ctx) => {
    for (const p of particles!.vertical) drawParticle(ctx, p, 0.16)
    for (const p of particles!.diagonal) drawParticle(ctx, p, 0.15)
  })
  arcLayer = makeLayer((ctx) => {
    for (const p of particles!.arc) drawParticle(ctx, p, 0.17)
  })
  centerLayer = makeLayer((ctx) => {
    for (const p of particles!.center) drawParticle(ctx, p, 0.11)
  })
}

function draw(t: number) {
  const c = canvas.value
  if (!c || !particles || !lineLayer || !arcLayer || !centerLayer) return
  const ctx = c.getContext('2d')
  if (!ctx) return

  // 清空设备像素区域；之后恢复 900×900 的逻辑坐标系。
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, c.width, c.height)
  ctx.restore()

  // 轻微的中心雾光，不改变“黑幕 + 白色粒子”的主视觉。
  const glow = ctx.createRadialGradient(450, 420, 0, 450, 420, 460)
  glow.addColorStop(0, 'rgba(190,215,240,0.035)')
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 900, 900)

  ctx.globalCompositeOperation = 'lighter'

  const cross = easeOutCubic(clamp((t - CROSS_START) / CROSS_DURATION))
  const sweep = easeInOutCubic(clamp((t - ARC_START) / ARC_DURATION)) * ARC_SWEEP
  const ray = easeOutCubic(clamp((t - RAY_START) / RAY_DURATION))
  const centerReveal = smoothstep(0.02, 0.32, t)

  // 交叉直线与圆弧使用预渲染粒子层，逐帧只做圆形/扇形裁切。
  if (cross > 0) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(CENTER_X, CENTER_Y, Math.max(0.1, cross * MAX_LINE_RADIUS), 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(lineLayer, 0, 0, 900, 900)
    ctx.restore()
  }

  if (sweep > 0) {
    if (sweep >= ARC_SWEEP - 0.1) {
      ctx.drawImage(arcLayer, 0, 0, 900, 900)
    } else {
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(CENTER_X, CENTER_Y)
      const clipRadius = 260
      for (let angle = 0; angle <= sweep; angle += 2) {
        const rad = (angle * Math.PI) / 180
        ctx.lineTo(
          CENTER_X + Math.cos(rad) * clipRadius,
          CENTER_Y - Math.sin(rad) * clipRadius
        )
      }
      const lastRad = (sweep * Math.PI) / 180
      ctx.lineTo(
        CENTER_X + Math.cos(lastRad) * clipRadius,
        CENTER_Y - Math.sin(lastRad) * clipRadius
      )
      ctx.closePath()
      ctx.clip()
      ctx.drawImage(arcLayer, 0, 0, 900, 900)
      ctx.restore()
    }
  }

  // 射线逐帧计算前沿渐隐，避免出现前沿亮斑。
  for (const p of particles.ray) {
    if (p.t > ray) continue
    const front = ray < 0.999 ? 1 - smoothstep(Math.max(0, ray - 0.14), ray, p.t) : 1
    drawParticle(ctx, p, 0.16, front)
  }

  ctx.globalAlpha = centerReveal
  ctx.drawImage(centerLayer, 0, 0, 900, 900)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

function start() {
  if (!overlay.value || !canvas.value) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) return

  prepare()
  visible.value = true
  overlay.value.style.pointerEvents = 'auto'
  overlay.value.style.opacity = '0'
  active = true
  routeReady = false
  fadeAt = null
  startAt = performance.now() / 1000
  sizeCanvas()

  if (!raf) raf = requestAnimationFrame(frame)
}

function frame(now: number) {
  if (!active || !overlay.value) return
  const t = now / 1000 - startAt

  let opacity = smoothstep(0, FADE_IN, t)
  if (routeReady && t >= HOLD_END) fadeAt ??= t
  if (t >= MAX_HOLD) fadeAt ??= t
  if (fadeAt !== null) {
    opacity = 1 - smoothstep(0, FADE_OUT, t - fadeAt)
    if (opacity <= 0.001) {
      finish()
      return
    }
  }

  overlay.value.style.opacity = opacity.toFixed(3)
  draw(t)
  raf = requestAnimationFrame(frame)
}

function finish() {
  active = false
  raf = 0
  visible.value = false
  fadeAt = null
  if (overlay.value) {
    overlay.value.style.opacity = '0'
    overlay.value.style.pointerEvents = 'none'
  }
}

function isPageChange(to: string) {
  const target = new URL(to, window.location.href)
  const current = new URL(window.location.href)
  return target.pathname !== current.pathname || target.search !== current.search
}

function shouldSuppress(target: URL) {
  const root = document.documentElement
  if (root.dataset.boot === 'run') return true
  if (root.dataset.gate === 'open' && document.getElementById('cfs-gate')) return true

  // 回到首页且尚未签收入站必读：这是欢迎/拦截页，不叠加转场。
  const targetHome = target.pathname.replace(/\/index\.html$/, '/') === withBase('/')
  if (targetHome) {
    try {
      const seen =
        localStorage.getItem('cfs-gate-seen') === '1' ||
        sessionStorage.getItem('cfs-gate') === 'done'
      if (!seen) return true
    } catch {
      /* 存储被禁用时保守地视为未签收 */
      return true
    }
  }
  return false
}

function isScreeningPath(pathname: string) {
  const path = pathname.replace(/\/index\.html$/, '/')
  return path === withBase('/screen.html') || path === withBase('/screen')
}

function onBeforeRouteChange(to: string) {
  window.dispatchEvent(new Event('cfs-route-start'))
  if (!isPageChange(to)) return
  const target = new URL(to, window.location.href)
  // 筛查页有自己的采样与粒子阶段；不叠加全局黑幕转场。
  if (isScreeningPath(window.location.pathname) || isScreeningPath(target.pathname)) return
  if (shouldSuppress(target)) return
  start()
}

function onAfterRouteChange() {
  routeReady = true
  window.dispatchEvent(new Event('cfs-route-end'))
}

function onResize() {
  if (active) sizeCanvas()
}

onMounted(() => {
  router.onBeforeRouteChange = onBeforeRouteChange
  router.onAfterRouteChange = onAfterRouteChange
  window.addEventListener('resize', onResize)
  // 欢迎页/开场序列结束后再空转预渲染，避免第一次链接跳转承担构图成本。
  prewarm = window.setTimeout(() => {
    if (document.documentElement.dataset.boot !== 'run') prepare()
  }, 3600)
})

onBeforeUnmount(() => {
  if (router.onBeforeRouteChange === onBeforeRouteChange) delete router.onBeforeRouteChange
  if (router.onAfterRouteChange === onAfterRouteChange) delete router.onAfterRouteChange
  window.removeEventListener('resize', onResize)
  window.clearTimeout(prewarm)
  if (raf) cancelAnimationFrame(raf)
  raf = 0
})
</script>

<template>
  <div
    v-show="visible"
    ref="overlay"
    class="page-transition"
    aria-hidden="true"
    data-pagefind-ignore
  >
    <canvas ref="canvas" />
  </div>
</template>

<style scoped>
.page-transition {
  position: fixed;
  inset: 0;
  z-index: 320;
  background: #03060b;
  opacity: 0;
  pointer-events: none;
}

.page-transition canvas {
  display: block;
  width: 100%;
  height: 100%;
}

@media print {
  .page-transition {
    display: none;
  }
}
</style>
