<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Content, useData, withBase } from 'vitepress'

const { frontmatter } = useData()

const orb = ref<HTMLDivElement | null>(null)
const cvs = ref<HTMLCanvasElement | null>(null)
const MAIL = '3971955058@qq.com'
const MAILTO = `mailto:${MAIL}?subject=${encodeURIComponent('投稿 · 对外档室')}`

interface Dust {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  a: number
  ph: number
  sp: number
}

let ctx: CanvasRenderingContext2D | null = null
let raf = 0
let ro: ResizeObserver | null = null
let W = 0
let H = 0
let R = 0
let dust: Dust[] = []

function seedDust() {
  dust = Array.from({ length: 116 }, () => {
    const angle = Math.random() * Math.PI * 2
    const radius = Math.sqrt(Math.random()) * R * 0.94
    return {
      x: W / 2 + Math.cos(angle) * radius,
      y: H / 2 + Math.sin(angle) * radius,
      vx: (Math.random() - 0.5) * 0.16,
      vy: (Math.random() - 0.5) * 0.16,
      r: 0.5 + Math.random() * 1.5,
      a: 0.12 + Math.random() * 0.34,
      ph: Math.random() * Math.PI * 2,
      sp: 0.0004 + Math.random() * 0.001,
    }
  })
}

function resetParticle(p: Dust) {
  const angle = Math.random() * Math.PI * 2
  const radius = Math.sqrt(Math.random()) * R * 0.9
  p.x = W / 2 + Math.cos(angle) * radius
  p.y = H / 2 + Math.sin(angle) * radius
  p.vx = (Math.random() - 0.5) * 0.16
  p.vy = (Math.random() - 0.5) * 0.16
}

function resize() {
  const el = orb.value
  const canvas = cvs.value
  if (!el || !canvas) return
  const rect = el.getBoundingClientRect()
  W = rect.width
  H = rect.height
  R = Math.min(W, H) / 2
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.round(W * dpr)
  canvas.height = Math.round(H * dpr)
  ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  seedDust()
}

function paint(now: number) {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)
  ctx.save()
  ctx.beginPath()
  ctx.arc(W / 2, H / 2, R, 0, Math.PI * 2)
  ctx.clip()
  ctx.globalCompositeOperation = 'lighter'

  for (const p of dust) {
    p.x += p.vx
    p.y += p.vy
    const dx = p.x - W / 2
    const dy = p.y - H / 2
    if (dx * dx + dy * dy > R * R * 0.98) resetParticle(p)
    const alpha = p.a * (0.55 + 0.45 * Math.sin(now * p.sp + p.ph))
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, alpha)})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

function loop(now: number) {
  paint(now)
  raf = requestAnimationFrame(loop)
}

onMounted(() => {
  resize()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    paint(performance.now())
  } else {
    raf = requestAnimationFrame(loop)
  }
  ro = new ResizeObserver(resize)
  if (orb.value) ro.observe(orb.value)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
})
</script>

<template>
  <div class="submit-page">
    <div class="submit-lamp" aria-hidden="true" />
    <div class="submit-orb" ref="orb" aria-hidden="true">
      <div class="submit-orb__mist" />
      <canvas ref="cvs" />
    </div>

    <a class="submit-back" :href="withBase('/')">← 返回对外档室</a>

    <main class="submit-content">
      <p class="submit-kicker">CENTER FIRING STAR / OUTREACH ARCHIVE</p>
      <h1>{{ frontmatter.title ?? '投稿页面' }}</h1>
      <p class="submit-sub">SUBMISSION OFFICE · 恒星级 · 邮箱制接收</p>

      <a class="submit-mail" :href="MAILTO">{{ MAIL }}</a>

      <div class="submit-doc">
        <Content />
      </div>

      <p class="submit-foot">中启星 · 对外档室 · 投稿接收处</p>
    </main>
  </div>
</template>

<style scoped>
.submit-page {
  position: relative;
  min-height: 100vh;
  overflow-x: hidden;
  background: #040506;
  color: #fff;
}

.submit-lamp {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 0% 0%, rgba(255, 193, 112, 0.28), transparent 43%),
    linear-gradient(125deg, rgba(255, 193, 112, 0.08), transparent 48%);
}

.submit-lamp::before {
  content: '';
  position: absolute;
  top: -80px;
  left: -80px;
  width: 280px;
  height: 280px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 222, 164, 0.46), transparent 68%);
  filter: blur(12px);
}

/* 台灯光：梯形，上窄下宽 */
.submit-lamp::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 78vw;
  height: 100vh;
  background: linear-gradient(
    180deg,
    rgba(255, 198, 122, 0.18),
    rgba(255, 198, 122, 0.055) 58%,
    transparent 92%
  );
  clip-path: polygon(0 0, 16% 0, 92% 100%, 7% 100%);
  transform: rotate(-2deg);
  transform-origin: 0 0;
  filter: blur(7px);
}

.submit-orb {
  position: fixed;
  top: 50%;
  left: 50%;
  z-index: 2;
  width: min(78vmin, 760px);
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  overflow: hidden;
  pointer-events: none;
  background: radial-gradient(
    circle at 50% 46%,
    rgba(255, 255, 255, 0.1),
    rgba(255, 255, 255, 0.028) 48%,
    rgba(0, 0, 0, 0) 70%
  );
  -webkit-mask-image: radial-gradient(
    circle at 50% 50%,
    #000 0%,
    #000 31%,
    rgba(0, 0, 0, 0.82) 49%,
    rgba(0, 0, 0, 0.38) 66%,
    transparent 79%
  );
  mask-image: radial-gradient(
    circle at 50% 50%,
    #000 0%,
    #000 31%,
    rgba(0, 0, 0, 0.82) 49%,
    rgba(0, 0, 0, 0.38) 66%,
    transparent 79%
  );
}

.submit-orb__mist {
  position: absolute;
  inset: -18%;
  background:
    radial-gradient(circle at 42% 38%, rgba(255, 255, 255, 0.19), transparent 46%),
    radial-gradient(circle at 58% 62%, rgba(255, 255, 255, 0.11), transparent 45%),
    radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.055), transparent 60%);
  filter: blur(22px);
  opacity: 0.72;
  pointer-events: none;
  animation: mist-drift 26s ease-in-out infinite alternate;
}

@keyframes mist-drift {
  from {
    transform: translate3d(-2%, -1%, 0) scale(1);
  }
  to {
    transform: translate3d(2%, 1.5%, 0) scale(1.04);
  }
}

.submit-orb canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.submit-back {
  position: fixed;
  top: 24px;
  right: 28px;
  z-index: 4;
  font: 10px/1.5 var(--mono);
  letter-spacing: 0.08em;
  /* 返回入口是这页唯一的出口，别让它淡到看不见 */
  color: rgba(255, 255, 255, 0.72);
  text-decoration: none;
  transition: color 0.2s ease;
}

.submit-back:hover {
  color: #f0c38a;
}

.submit-content {
  position: relative;
  z-index: 1;
  width: min(760px, 100%);
  min-height: 100vh;
  margin: 0 auto;
  padding: 15vh 24px 9vh;
  text-align: right;
  text-shadow: 0 1px 16px rgba(0, 0, 0, 0.7);
}

.submit-kicker {
  margin: 0 0 14px;
  font: 9px/1.4 var(--mono);
  letter-spacing: 0.24em;
  color: rgba(240, 211, 168, 0.72);
}

.submit-content h1 {
  margin: 0;
  padding: 0;
  border: 0;
  font: 500 64px/1.2 var(--serif);
  letter-spacing: 0.2em;
  text-indent: 0.2em;
  color: #fff;
  text-align: center;
  text-shadow: 0 0 42px rgba(255, 255, 255, 0.16);
}

.submit-sub {
  margin: 16px 0 0;
  font: 9.5px/1.5 var(--mono);
  letter-spacing: 0.16em;
  color: rgba(255, 255, 255, 0.62);
}

.submit-mail {
  display: inline-block;
  margin-top: 30px;
  padding: 11px 20px;
  border: 1px solid rgba(240, 211, 168, 0.55);
  background: rgba(255, 255, 255, 0.035);
  color: #f0d3a8;
  text-decoration: none;
  font: 500 12px/1 var(--mono);
  letter-spacing: 0.08em;
  transition: background 0.2s ease, color 0.2s ease;
}

.submit-mail:hover {
  background: rgba(240, 211, 168, 0.14);
  color: #fff;
}

.submit-doc {
  width: 100%;
  margin: 38px 0 0;
  padding: 0;
  border: 0;
  background: none;
  text-align: right;
  font: 400 14px/1.95 var(--serif);
  color: rgba(255, 255, 255, 0.72);
}

.submit-doc :deep(p) {
  margin: 0 0 0.9em;
}

.submit-doc :deep(p:last-child) {
  margin-bottom: 0;
}

.submit-doc :deep(a) {
  color: #f0c38a;
  text-decoration-color: rgba(240, 195, 138, 0.4);
}

.submit-doc :deep(strong) {
  color: #fff;
  font-weight: 500;
}

.submit-doc :deep(ul) {
  margin: 0.6em 0 1em;
  padding-left: 1.4em;
}

.submit-doc :deep(li) {
  margin: 0.28em 0;
}

.submit-doc :deep(li::marker) {
  color: rgba(240, 195, 138, 0.72);
}

.submit-doc :deep(h2) {
  margin: 1.7em 0 0.65em;
  padding: 0 0 0.4em;
  border: 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  font: 500 16px/1.5 var(--serif);
  letter-spacing: 0.08em;
  color: #fff;
}

.submit-doc :deep(details) {
  margin: 22px 0 6px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(0, 0, 0, 0.28);
  text-align: left;
}

.submit-doc :deep(summary) {
  padding: 13px 16px;
  cursor: pointer;
  list-style: none;
  text-align: right;
  font: 10.5px/1.6 var(--mono);
  letter-spacing: 0.06em;
  color: #f0d3a8;
}

.submit-doc :deep(summary)::-webkit-details-marker {
  display: none;
}

.submit-doc :deep(summary)::before {
  content: '＋ ';
  color: rgba(240, 211, 168, 0.62);
}

.submit-doc :deep(details[open] summary)::before {
  content: '－ ';
}

.submit-doc :deep(details[open] summary) {
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.submit-doc :deep(details > *) {
  padding-left: 16px;
  padding-right: 16px;
}

.submit-doc :deep(details > *:last-child) {
  padding-bottom: 16px;
}

.submit-foot {
  margin: 36px 0 0;
  font: 9px/1.6 var(--mono);
  letter-spacing: 0.14em;
  color: rgba(255, 255, 255, 0.55);
  text-align: right;
}

@media (max-width: 720px) {
  .submit-back {
    top: 16px;
    right: 16px;
  }

  .submit-orb {
    width: 94vmin;
  }

  .submit-content {
    padding: 12vh 16px 8vh;
  }

  .submit-content h1 {
    font-size: 40px;
    letter-spacing: 0.12em;
    text-indent: 0.12em;
  }

  .submit-doc {
    margin-top: 28px;
    padding: 18px 16px 20px;
    font-size: 13px;
  }

  .submit-doc :deep(details) {
    margin-top: 18px;
  }

  .submit-doc :deep(summary) {
    padding: 12px 13px;
  }

  .submit-doc :deep(details > *) {
    padding-left: 13px;
    padding-right: 13px;
  }

  .submit-mail {
    margin-top: 24px;
    font-size: 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .submit-back,
  .submit-mail {
    transition: none;
  }

  .submit-orb__mist {
    animation: none;
  }
}
</style>
