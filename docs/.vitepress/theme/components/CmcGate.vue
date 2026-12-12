<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CmcRadar from './CmcRadar.vue'
import CmcCertificate from './CmcCertificate.vue'
import { createCert, grantCert, cmcCert, type CmcCert } from '../lib/cmc'

/**
 * CMC 相位门禁
 *
 * 流程：无证书 → cmc.tst 握手（必失败）→ 临时数据串更新 → 雷达滑动 → 临时证书。
 * 证书确认后写入 sessionStorage，本会话内不再拦截。
 * 门禁只覆盖界面：JS 失效时正文仍然可读，与入站拦截层同一套降级策略。
 */

type Stage = 'notice' | 'protocol' | 'protocol-fail' | 'updating' | 'gesture' | 'certificate'

const props = withDefaults(
  defineProps<{ threshold?: number; mode?: 'doc' | 'quick' }>(),
  { threshold: 0, mode: 'doc' }
)

const emit = defineEmits<{
  (e: 'granted', cert: CmcCert): void
  (e: 'close'): void
}>()

const open = ref(false)
const stage = ref<Stage>('notice')
const progress = ref(0)
const dataLine = ref('')
const pendingCert = ref<CmcCert | null>(null)
const revisit = ref(false)
const panel = ref<HTMLElement | null>(null)

const DOTS = 54
const dotsOn = computed(() => Math.round(progress.value * DOTS))
const dataLines = [
  '校验源磁签名…',
  '同步相位基线…',
  '写入临时数据串…',
  '校准滑动窗口…',
]

let raf = 0
let stageTimer: ReturnType<typeof setTimeout> | null = null
let dataTimer: ReturnType<typeof setInterval> | null = null
let dataIndex = 0
let returnFocus: HTMLElement | null = null

/* ---------- 生命周期 ---------- */

async function show() {
  if (open.value) return
  returnFocus = (document.activeElement as HTMLElement | null) ?? null
  open.value = true
  reset()

  // 本会话已有有效证书：直接展示，不再重复检测
  const existing = cmcCert.value
  if (existing && existing.expiresAt > Date.now()) {
    pendingCert.value = existing
    revisit.value = true
    stage.value = 'certificate'
  }

  document.documentElement.classList.add('is-cmc-open')
  await nextTick()
  focusFirst()
}

function close() {
  if (!open.value) return
  open.value = false
  cancelTimers()
  document.documentElement.classList.remove('is-cmc-open')
  returnFocus?.focus?.()
  returnFocus = null
  emit('close')
}

function reset() {
  cancelTimers()
  stage.value = 'notice'
  progress.value = 0
  dataLine.value = ''
  pendingCert.value = null
  revisit.value = false
}

function cancelTimers() {
  if (raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
  if (stageTimer) {
    clearTimeout(stageTimer)
    stageTimer = null
  }
  if (dataTimer) {
    clearInterval(dataTimer)
    dataTimer = null
  }
}

function focusFirst() {
  const target =
    panel.value?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.value ?? null
  target?.focus()
}

/* ---------- 阶段 ---------- */

function runProgress(ms: number, done: () => void) {
  if (raf) cancelAnimationFrame(raf)
  if (stageTimer) {
    clearTimeout(stageTimer)
    stageTimer = null
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const started = performance.now()
  progress.value = 0

  const finish = () => {
    progress.value = 1
    done()
  }

  if (reduced) {
    progress.value = 1
    stageTimer = setTimeout(done, ms)
    return
  }

  const tick = (now: number) => {
    const ratio = Math.min(1, (now - started) / ms)
    progress.value = ratio
    if (ratio < 1) raf = requestAnimationFrame(tick)
    else finish()
  }
  raf = requestAnimationFrame(tick)
}

function startProtocol() {
  stage.value = 'protocol'
  progress.value = 0
  runProgress(2600, () => {
    stage.value = 'protocol-fail'
  })
}

function startManual() {
  stage.value = 'updating'
  progress.value = 0
  dataIndex = 0
  dataLine.value = dataLines[0]
  if (dataTimer) clearInterval(dataTimer)
  dataTimer = setInterval(() => {
    dataIndex = (dataIndex + 1) % dataLines.length
    dataLine.value = dataLines[dataIndex]
  }, 460)
  runProgress(2300, () => {
    if (dataTimer) {
      clearInterval(dataTimer)
      dataTimer = null
    }
    stage.value = 'gesture'
  })
}

function onRadarPass(stats: { duration: number; segments: number }) {
  pendingCert.value = createCert({
    threshold: props.threshold,
    duration: stats.duration,
    segments: stats.segments,
  })
  stage.value = 'certificate'
}

function onRadarFail() {
  /* 雷达自己展示失败原因与重试；门禁层不额外处理 */
}

function confirmCert() {
  if (!pendingCert.value) return
  grantCert(pendingCert.value)
  emit('granted', pendingCert.value)
  close()
}

/* ---------- 键盘 / 焦点 ---------- */

function trapTab(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !panel.value) return
  const items = Array.from(
    panel.value.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]'
    )
  ).filter((el) => el.offsetParent !== null && el !== panel.value)
  if (!items.length) return
  const first = items[0]
  const last = items[items.length - 1]
  const current = document.activeElement as HTMLElement | null
  if (event.shiftKey && (current === first || !panel.value.contains(current))) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && current === last) {
    event.preventDefault()
    first.focus()
  }
}

function onDocumentKey(event: KeyboardEvent) {
  if (!open.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  trapTab(event)
}

watch(stage, async () => {
  await nextTick()
  focusFirst()
})

onMounted(() => {
  document.addEventListener('keydown', onDocumentKey, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onDocumentKey, true)
  document.documentElement.classList.remove('is-cmc-open')
  cancelTimers()
})

defineExpose({ open: show, close })
</script>

<template>
  <Teleport to="body">
    <Transition name="cmc-fade">
      <div
        v-if="open"
        class="cmc"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cmc-title"
        @click.self="close"
      >
        <div ref="panel" class="cmc__panel" tabindex="-1">
          <div class="cmc__bar">
            <span class="cmc__kicker">CMC 相位稳定检测 · 临时证书签发</span>
            <button class="cmc__close" type="button" aria-label="关闭 CMC 检测" @click="close">
              ×
            </button>
          </div>

          <div class="cmc__body">
            <section v-if="stage === 'notice'" class="cmc-notice">
              <p class="cmc__eyebrow">ACCESS CONTROL / CMC</p>
              <h2 id="cmc-title" class="cmc__title">您目前没有 CMC 检测虚拟证书</h2>
              <p class="cmc__lede">
                <template v-if="mode === 'doc' && threshold > 0">
                  该条目登记了 CMC 相位门槛 <b>{{ threshold.toFixed(2) }}</b>。档室需要一次临时相位稳定检测，才能在本次会话内放行。
                </template>
                <template v-else>
                  完成一次临时相位稳定检测，档室会签发本会话有效的 CMC 临时证书；登记了相位门槛的条目将自动放行。
                </template>
              </p>

              <div class="cmc-options">
                <button class="cmc-option" type="button" data-autofocus @click="startProtocol">
                  <span class="cmc-option__no">01</span>
                  <span class="cmc-option__text">
                    <strong>我的设备兼容 cmc.tst 协议</strong>
                    <em>尝试与本机 CMC 检测硬件握手</em>
                  </span>
                  <span class="cmc-option__arrow" aria-hidden="true">→</span>
                </button>
                <button class="cmc-option" type="button" @click="startManual">
                  <span class="cmc-option__no">02</span>
                  <span class="cmc-option__text">
                    <strong>我没有 CMC 检测设备</strong>
                    <em>下载临时检测数据串，手动校准</em>
                  </span>
                  <span class="cmc-option__arrow" aria-hidden="true">→</span>
                </button>
              </div>

              <p class="cmc__fine">检测在浏览器内完成。档室不采集、不存储您的 CMC 生物特征。</p>
            </section>

            <section v-else-if="stage === 'protocol' || stage === 'updating'" class="cmc-progress">
              <p class="cmc__eyebrow">
                {{ stage === 'protocol' ? 'cmc.tst / HANDSHAKE' : 'TEMP DATA / UPDATE' }}
              </p>
              <h2 id="cmc-title" class="cmc__title">
                {{
                  stage === 'protocol'
                    ? '正在尝试连接 cmc.tst 协议设备'
                    : '正在更新最新临时 CMC 检测数据串'
                }}
              </h2>
              <div class="cmc-dots" :class="{ 'is-updating': stage === 'updating' }" aria-hidden="true">
                <i v-for="n in DOTS" :key="n" :class="{ 'is-on': n <= dotsOn }" />
              </div>
              <p class="cmc__progress-label" role="status" aria-live="polite">
                {{ stage === 'protocol' ? '正在探测本机检测端口…' : dataLine }}
              </p>
              <p class="cmc__fine">请勿关闭本页。</p>
            </section>

            <section v-else-if="stage === 'protocol-fail'" class="cmc-fail">
              <p class="cmc__eyebrow">cmc.tst / NO DEVICE</p>
              <h2 id="cmc-title" class="cmc__title">未检测到您的 cmc.tst 协议设备</h2>
              <p class="cmc__lede">可能是版本过旧或不兼容。您可以再试一次，或改用临时数据串手动校准。</p>
              <div class="cmc-actions">
                <button class="cmc-btn cmc-btn--ghost" type="button" data-autofocus @click="startProtocol">
                  重试握手
                </button>
                <button class="cmc-btn" type="button" @click="startManual">
                  我没有检测设备
                </button>
              </div>
              <p class="cmc__fine">重试不会改变结果——协议设备不在线。</p>
            </section>

            <section v-else-if="stage === 'gesture'" class="cmc-gesture">
              <p class="cmc__eyebrow">MANUAL CALIBRATION</p>
              <h2 id="cmc-title" class="cmc__title">请按照提示，快速按照指示方向滑动</h2>
              <CmcRadar @pass="onRadarPass" @fail="onRadarFail" />
            </section>

            <section v-else-if="stage === 'certificate' && pendingCert" class="cmc-cert-stage">
              <p class="cmc__eyebrow">CLEARANCE GRANTED</p>
              <h2 id="cmc-title" class="cmc__title">
                {{ revisit ? '当前 CMC 临时证书仍然有效' : '相位校验通过，临时证书已签发' }}
              </h2>
              <CmcCertificate :cert="pendingCert" :threshold="threshold" />
              <div class="cmc-actions cmc-actions--center">
                <button class="cmc-btn cmc-btn--wide" type="button" data-autofocus @click="confirmCert">
                  {{ mode === 'quick' ? '确认并关闭' : '确认并继续阅读' }}
                </button>
              </div>
            </section>
          </div>

          <div class="cmc__foot">
            <span>中启星 · 对外档室 · 自动应答</span>
            <span>{{ mode === 'doc' && threshold > 0 ? `登记门槛 ${threshold.toFixed(2)}` : '临时证书 · 本会话有效' }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
