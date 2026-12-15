<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 边角活性相：磁粒点阵（Canvas）+ 顶缘光带 + 左缘发丝流（纯 CSS）。
 * 铁律：装饰层 pointer-events:none、z-index 低于文档栏；
 *       移动端（≤768px）与 pending-reduced-motion 只留静态发丝线。
 */
const cvs = ref<HTMLCanvasElement | null>(null)
let raf = 0
let cleanup: (() => void) | null = null

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cleanup?.()
})

interface Grain {
  x: number
  y: number
  r: number
  ph: number
  sp: number
  dx: number
  dy: number
  a: number
}

onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (matchMedia('(max-width: 768px)').matches) return

  const canvas = cvs.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  const dpr = Math.min(2, window.devicePixelRatio || 1)

  let W = 0
  let H = 0
  let grains: Grain[] = []

  function resize() {
    W = window.innerWidth
    H = window.innerHeight
    canvas!.width = Math.round(W * dpr)
    canvas!.height = Math.round(H * dpr)
    canvas!.style.width = `${W}px`
    canvas!.style.height = `${H}px`
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)

    // 版心与页眉页脚把四角盖住了；把磁粒画在版心外侧的可见边带里，
    // 这样 z-index 仍低于文档栏，不压正文，也没有「看不见的动效」。
    const main = document.querySelector('.vault__main')?.getBoundingClientRect()
    const head = document.querySelector('.vault__head')?.getBoundingClientRect()
    const foot = document.querySelector('.vault__foot')?.getBoundingClientRect()
    const top = Math.max(0, Math.min(H, (head?.bottom ?? 0) + 6))
    const bottom = Math.max(top + 40, Math.min(H, (foot?.top ?? H) - 6))
    const left = Math.max(0, Math.floor(main?.left ?? 0))
    const right = Math.min(W, Math.ceil(main?.right ?? W))
    const side = Math.max(0, Math.min(left, W - right))
    const perSide = side >= 48 ? Math.min(46, Math.max(28, Math.round(side / 11))) : 0

    grains = []
    const add = (x0: number, x1: number) => {
      if (perSide === 0 || x1 - x0 < 16 || bottom - top < 60) return
      for (let i = 0; i < perSide; i++) {
        const span = bottom - top - 16
        const yNearEdge = Math.random() < 0.6
        const y = yNearEdge
          ? Math.random() < 0.5
            ? top + 8 + Math.random() * span * 0.28
            : bottom - 8 - Math.random() * span * 0.28
          : top + 8 + Math.random() * span
        grains.push({
          x: x0 + 8 + Math.random() * (x1 - x0 - 16),
          y,
          r: 1.5 + Math.random() * 1.2,
          ph: Math.random() * Math.PI * 2,
          sp: (Math.PI * 2) / (5000 + Math.random() * 1200),
          dx: (Math.random() - 0.5) * 8,
          dy: (Math.random() - 0.5) * 8,
          a: 0.26 + Math.random() * 0.24,
        })
      }
    }
    add(0, left)
    add(right, W)
  }

  const start = performance.now()
  // 磁粒取装饰色 token（--deco = 规格的 --cfs-mist）；夜间换成提亮的同色相，
  // 免得深底上的点阵糊成一团看不见。
  const grainColor = () =>
    getComputedStyle(document.documentElement).getPropertyValue('--deco').trim() || '#95a9b4'
  let fill = grainColor()
  const theme = new MutationObserver(() => {
    fill = grainColor()
  })
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

  function tick(now: number) {
    const t = now - start
    ctx!.clearRect(0, 0, W, H)
    ctx!.fillStyle = fill
    for (const d of grains) {
      const breathe = 0.55 + 0.45 * Math.sin(d.sp * t + d.ph)
      ctx!.globalAlpha = d.a * breathe
      ctx!.beginPath()
      ctx!.arc(d.x + d.dx * breathe, d.y + d.dy * breathe, d.r, 0, 7)
      ctx!.fill()
    }
    raf = requestAnimationFrame(tick)
  }

  resize()
  window.addEventListener('resize', resize)
  raf = requestAnimationFrame(tick)

  cleanup = () => {
    window.removeEventListener('resize', resize)
    theme.disconnect()
  }
})
</script>

<template>
  <div class="cfs-fx" aria-hidden="true">
    <canvas ref="cvs" class="cfs-fx__grains" />
    <div class="cfs-fx__band" />
    <div class="cfs-fx__flow" />
  </div>
</template>
