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

  const CORNER = 0.24
  const PER_CORNER = 24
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

    grains = []
    for (const [cx, cy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      for (let i = 0; i < PER_CORNER; i++) {
        grains.push({
          x: (cx ? 1 - Math.random() * CORNER : Math.random() * CORNER) * W,
          y: (cy ? 1 - Math.random() * CORNER : Math.random() * CORNER) * H,
          r: 1.5 + Math.random(),
          ph: Math.random() * Math.PI * 2,
          sp: (Math.PI * 2) / (5000 + Math.random() * 1000),
          dx: (Math.random() - 0.5) * 12,
          dy: (Math.random() - 0.5) * 12,
          a: 0.08 + Math.random() * 0.12,
        })
      }
    }
  }

  const start = performance.now()
  function tick(now: number) {
    const t = now - start
    ctx!.clearRect(0, 0, W, H)
    ctx!.fillStyle = '#95A9B4'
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

  cleanup = () => window.removeEventListener('resize', resize)
})
</script>

<template>
  <div class="cfs-fx" aria-hidden="true">
    <canvas ref="cvs" class="cfs-fx__grains" />
    <div class="cfs-fx__band" />
    <div class="cfs-fx__flow" />
  </div>
</template>
