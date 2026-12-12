<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * CMC 相位滑动检测
 *
 * 提示 1–3 个方向；可以一笔画成折线，也可以分笔依次划过。
 * 轨迹用 RDP 简化成折线段，按 45° 扇区归类为上下左右，逐段与提示比对。
 * 也支持方向键——既照顾无触控设备，也让这段仪式可被自动化验证。
 */

type Dir = 'up' | 'right' | 'down' | 'left'
interface Point {
  x: number
  y: number
}

const emit = defineEmits<{
  (e: 'pass', stats: { duration: number; segments: number }): void
  (e: 'fail', reason: string): void
}>()

const DIRS: Dir[] = ['up', 'right', 'down', 'left']
const ARROW: Record<Dir, string> = { up: '↑', right: '→', down: '↓', left: '←' }
const POS: Record<Dir, Point> = {
  up: { x: 160, y: 38 },
  right: { x: 282, y: 160 },
  down: { x: 160, y: 282 },
  left: { x: 38, y: 160 },
}
const WINDOW_MS = 15000
const MIN_SEGMENT = 26

const sequence = ref<Dir[]>([])
const strokes = ref<Point[][]>([])
const keyDirs = ref<Dir[]>([])
const drawing = ref(false)
const passed = ref(false)
const failed = ref(false)
const message = ref('')
const remaining = ref(WINDOW_MS)
const timerOn = ref(false)

const stageEl = ref<HTMLElement | null>(null)
const svgEl = ref<SVGSVGElement | null>(null)

let current: Point[] | null = null
let timerId: ReturnType<typeof setInterval> | null = null
let passTimer: ReturnType<typeof setTimeout> | null = null
let startAt = 0

/* ---------- 提示序列 ---------- */

function newSequence() {
  const roll = Math.random()
  const length = roll < 0.34 ? 1 : roll < 0.78 ? 2 : 3
  const out: Dir[] = []
  while (out.length < length) {
    const dir = DIRS[Math.floor(Math.random() * DIRS.length)]
    if (out[out.length - 1] === dir) continue
    out.push(dir)
  }
  sequence.value = out
}

/* ---------- 计时 ---------- */

function begin() {
  if (timerOn.value || passed.value || failed.value) return
  startAt = Date.now()
  timerOn.value = true
  timerId = setInterval(() => {
    const left = WINDOW_MS - (Date.now() - startAt)
    remaining.value = Math.max(0, left)
    if (left <= 0) {
      stopTimer()
      fail('相位窗口已关闭，请重试')
    }
  }, 100)
}

function stopTimer() {
  timerOn.value = false
  if (timerId) {
    clearInterval(timerId)
    timerId = null
  }
}

/* ---------- 几何 ---------- */

function toPoint(event: PointerEvent): Point {
  const svg = svgEl.value
  if (!svg) return { x: 0, y: 0 }
  const rect = svg.getBoundingClientRect()
  return {
    x: ((event.clientX - rect.left) / rect.width) * 320,
    y: ((event.clientY - rect.top) / rect.height) * 320,
  }
}

function sqSegDist(p: Point, a: Point, b: Point): number {
  let x = a.x
  let y = a.y
  let dx = b.x - x
  let dy = b.y - y
  if (dx !== 0 || dy !== 0) {
    const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy)
    if (t > 1) {
      x = b.x
      y = b.y
    } else if (t > 0) {
      x += dx * t
      y += dy * t
    }
  }
  dx = p.x - x
  dy = p.y - y
  return dx * dx + dy * dy
}

function simplify(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points.slice()
  const keep = new Array<boolean>(points.length).fill(false)
  keep[0] = true
  keep[points.length - 1] = true
  const stack: Array<[number, number]> = [[0, points.length - 1]]
  const sqEps = epsilon * epsilon

  while (stack.length) {
    const [first, last] = stack.pop()!
    let maxDist = 0
    let index = -1
    for (let i = first + 1; i < last; i++) {
      const dist = sqSegDist(points[i], points[first], points[last])
      if (dist > maxDist) {
        maxDist = dist
        index = i
      }
    }
    if (maxDist > sqEps && index > 0) {
      keep[index] = true
      stack.push([first, index], [index, last])
    }
  }

  return points.filter((_, i) => keep[i])
}

function classify(dx: number, dy: number): Dir | null {
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  const axes: Array<[Dir, number]> = [
    ['right', 0],
    ['down', 90],
    ['left', 180],
    ['up', -90],
  ]
  let best: Dir | null = null
  let bestDiff = Infinity
  for (const [dir, target] of axes) {
    const diff = Math.abs(((angle - target + 540) % 360) - 180)
    if (diff < bestDiff) {
      bestDiff = diff
      best = dir
    }
  }
  return bestDiff <= 40 ? best : null
}

function strokeDirs(points: Point[]): Dir[] {
  const simplified = simplify(points, 12)
  const dirs: Dir[] = []
  for (let i = 1; i < simplified.length; i++) {
    const dx = simplified[i].x - simplified[i - 1].x
    const dy = simplified[i].y - simplified[i - 1].y
    if (Math.hypot(dx, dy) < MIN_SEGMENT) continue
    const dir = classify(dx, dy)
    if (!dir) continue
    if (dirs[dirs.length - 1] !== dir) dirs.push(dir)
  }
  return dirs
}

function mergeDirs(dirs: Dir[]): Dir[] {
  return dirs.filter((dir, index) => index === 0 || dir !== dirs[index - 1])
}

/* ---------- 绘制 ---------- */

function onPointerDown(event: PointerEvent) {
  if (passed.value || failed.value) return
  if (event.button !== undefined && event.button !== 0) return
  begin()
  keyDirs.value = []
  drawing.value = true
  const points: Point[] = [toPoint(event)]
  strokes.value.push(points)
  current = points
  try {
    ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
  } catch {
    /* 合成事件没有真实指针时忽略 */
  }
}

function onPointerMove(event: PointerEvent) {
  if (!drawing.value || !current) return
  const point = toPoint(event)
  const last = current[current.length - 1]
  if (Math.hypot(point.x - last.x, point.y - last.y) < 2) return
  current.push(point)
}

function onPointerUp() {
  if (!drawing.value) return
  drawing.value = false
  current = null
  evaluate()
}

/* ---------- 键盘 ---------- */

function onKey(event: KeyboardEvent) {
  const map: Record<string, Dir> = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
  }
  const dir = map[event.key]
  if (!dir) return
  event.preventDefault()
  if (passed.value || failed.value) return
  begin()
  strokes.value = []
  keyDirs.value.push(dir)
  evaluate()
}

/* ---------- 判定 ---------- */

function directions(): Dir[] {
  if (keyDirs.value.length) return mergeDirs(keyDirs.value)
  return mergeDirs(strokes.value.flatMap(strokeDirs))
}

function evaluate() {
  if (passed.value || failed.value) return
  const dirs = directions()

  if (!dirs.length) {
    message.value = '未识别到有效方向，请从圆盘中心向外划过'
    return
  }

  if (dirs.length < sequence.value.length) {
    message.value = `已识别 ${dirs.length}/${sequence.value.length} 段，继续…`
    return
  }

  if (dirs.length > sequence.value.length) {
    fail(`识别到 ${dirs.length} 段，提示只有 ${sequence.value.length} 段`)
    return
  }

  const wrong = dirs.findIndex((dir, index) => dir !== sequence.value[index])
  if (wrong >= 0) {
    fail(`第 ${wrong + 1} 段方向与提示不符`)
    return
  }

  pass()
}

function pass() {
  passed.value = true
  message.value = '相位锁定'
  stopTimer()
  const stats = {
    duration: Math.max(0, (Date.now() - startAt) / 1000),
    segments: sequence.value.length,
  }
  passTimer = setTimeout(() => emit('pass', stats), 700)
}

function fail(reason: string) {
  failed.value = true
  message.value = reason
  stopTimer()
  emit('fail', reason)
}

function retry() {
  stopTimer()
  if (passTimer) {
    clearTimeout(passTimer)
    passTimer = null
  }
  strokes.value = []
  keyDirs.value = []
  drawing.value = false
  current = null
  passed.value = false
  failed.value = false
  message.value = ''
  remaining.value = WINDOW_MS
  startAt = 0
  newSequence()
  stageEl.value?.focus()
}

const remainingSeconds = computed(() => Math.ceil(remaining.value / 1000))
const lastPoint = computed<Point | null>(() => {
  for (let i = strokes.value.length - 1; i >= 0; i--) {
    const stroke = strokes.value[i]
    if (stroke.length) return stroke[stroke.length - 1]
  }
  return null
})
const timerWidth = computed(() => `${Math.max(0, (remaining.value / WINDOW_MS) * 100)}%`)

onMounted(() => {
  newSequence()
  stageEl.value?.focus()
})

onBeforeUnmount(() => {
  stopTimer()
  if (passTimer) clearTimeout(passTimer)
})
</script>

<template>
  <div
    ref="stageEl"
    class="cmc-radar"
    tabindex="0"
    role="group"
    aria-label="CMC 相位滑动检测"
    data-autofocus
    :data-sequence="sequence.join(',')"
    @keydown="onKey"
  >
    <div class="cmc-radar__prompt">
      <span class="cmc-radar__prompt-label">指示方向</span>
      <ol class="cmc-radar__seq">
        <li
          v-for="(dir, index) in sequence"
          :key="`${dir}-${index}`"
          :data-dir="dir"
          :class="{ 'is-done': passed }"
        >
          <span class="cmc-radar__arrow">{{ ARROW[dir] }}</span>
          <em>{{ index + 1 }}</em>
        </li>
      </ol>
    </div>

    <div class="cmc-radar__dial">
      <svg
        ref="svgEl"
        class="cmc-radar__svg"
        viewBox="0 0 320 320"
        role="img"
        aria-label="相位检测圆盘"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <circle class="cmc-radar__ring" cx="160" cy="160" r="140" />
        <circle class="cmc-radar__ring is-inner" cx="160" cy="160" r="104" />
        <circle class="cmc-radar__ring is-inner" cx="160" cy="160" r="68" />
        <circle class="cmc-radar__ring is-core" cx="160" cy="160" r="30" />

        <line class="cmc-radar__axis" x1="18" y1="160" x2="302" y2="160" />
        <line class="cmc-radar__axis" x1="160" y1="18" x2="160" y2="302" />

        <g class="cmc-radar__sweep">
          <path
            class="cmc-radar__wedge"
            d="M160 160 L160 20 A140 140 0 0 1 259 61 Z"
          />
          <line x1="160" y1="160" x2="160" y2="20" />
        </g>

        <g
          v-for="dir in DIRS"
          :key="dir"
          class="cmc-radar__dir"
          :class="{ 'is-on': sequence.includes(dir) }"
        >
          <text
            :x="POS[dir].x"
            :y="POS[dir].y"
            text-anchor="middle"
            dominant-baseline="central"
          >
            {{ ARROW[dir] }}
          </text>
        </g>

        <g v-if="strokes.length" class="cmc-radar__trail-group">
          <polyline
            v-for="(stroke, index) in strokes"
            :key="index"
            class="cmc-radar__trail"
            :points="stroke.map((point) => `${point.x},${point.y}`).join(' ')"
          />
          <circle
            v-if="lastPoint"
            class="cmc-radar__cursor"
            :cx="lastPoint.x"
            :cy="lastPoint.y"
            r="4"
          />
        </g>
      </svg>
      <span class="cmc-radar__time">{{ remainingSeconds }}s</span>
    </div>

    <p v-if="message" class="cmc-radar__message" :class="{ 'is-bad': failed, 'is-good': passed }" role="status">
      {{ message }}
    </p>

    <div class="cmc-radar__bar" aria-hidden="true"><i :style="{ width: timerWidth }" /></div>

    <p class="cmc-radar__hint">沿箭头顺序，一笔画成折线或分笔依次划过；也可用方向键。</p>

    <div v-if="failed" class="cmc-radar__actions">
      <button class="cmc-btn cmc-btn--ghost" type="button" data-autofocus @click="retry">
        重试检测
      </button>
    </div>
  </div>
</template>
