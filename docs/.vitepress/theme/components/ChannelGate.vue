<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import Signet from './Signet.vue'

/**
 * 受限频道入场层。沿用 EntryGate 的语义：先验证/确认，再放行，
 * 但只负责频道页，不碰首页的进站必读 DOM。
 */
defineProps<{
  channel: string
  title: string
  permission: string
}>()

const emit = defineEmits<{ (e: 'enter'): void }>()
const btn = ref<HTMLButtonElement | null>(null)

onMounted(() => {
  btn.value?.focus()
})
</script>

<template>
  <div class="channel-gate" role="dialog" aria-modal="true" :aria-label="`${title} · 受限`">
    <div class="channel-gate__panel">
      <Signet class="channel-gate__signet" variant="seal" :size="82" title="中启星签牌" />
      <p class="channel-gate__kicker">INTERNAL CHANNEL / RESTRICTED</p>
      <h1 class="channel-gate__title">{{ title }}</h1>
      <p class="channel-gate__permission">{{ channel }} · 可阅读权限：{{ permission }}</p>
      <p class="channel-gate__copy">
        本频道记录外勤监测、派遣行动与未公开调度。<br />
        继续即确认你已获得中启星本部授权。
      </p>
      <button ref="btn" class="channel-gate__btn" type="button" @click="emit('enter')">
        验证并进入频道
      </button>
      <a class="channel-gate__back" :href="withBase('/')">返回对外档室</a>
    </div>
  </div>
</template>

<style scoped>
.channel-gate {
  position: fixed;
  inset: 0;
  z-index: 320;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: #0d1218;
  color: var(--ink-2);
  overflow-y: auto;
}

.channel-gate__panel {
  width: min(620px, 100%);
  padding: 38px 36px 34px;
  text-align: center;
  background: var(--surface);
  border: 1px solid var(--line);
  border-top: 3px solid var(--brand);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.24);
}

.channel-gate__signet {
  margin: 0 auto 18px;
  color: var(--ink);
}

.channel-gate__kicker {
  margin: 0 0 10px;
  font: 9px/1.2 var(--mono);
  letter-spacing: 0.24em;
  color: var(--ink-3);
}

.channel-gate__title {
  margin: 0;
  font: 500 27px/1.4 var(--serif);
  letter-spacing: 0.12em;
  color: var(--ink);
}

.channel-gate__permission {
  margin: 10px 0 0;
  font: 10px/1.6 var(--mono);
  letter-spacing: 0.08em;
  color: var(--brand-ink);
}

.channel-gate__copy {
  margin: 20px 0 0;
  font: 12px/2 var(--mono);
  color: var(--ink-3);
}

.channel-gate__btn {
  margin-top: 24px;
  padding: 11px 22px;
  border: 1px solid var(--brand);
  background: var(--brand);
  color: #fff;
  font: 500 11px/1 var(--mono);
  letter-spacing: 0.16em;
  cursor: pointer;
  transition: background-color 0.18s ease, border-color 0.18s ease;
}

/* hover 要把实色按钮「压深」，不能换成 --brand-ink：
   那是文字用的墨，夜间是浅蓝，白字压上去只剩 2.1:1。 */
.channel-gate__btn:hover,
.channel-gate__btn:focus-visible {
  background: color-mix(in srgb, var(--brand) 82%, #000);
  border-color: color-mix(in srgb, var(--brand) 82%, #000);
  outline: none;
}

.channel-gate__back {
  display: block;
  margin-top: 20px;
  font: 10px/1.5 var(--mono);
  letter-spacing: 0.08em;
  color: var(--ink-3);
  text-decoration: none;
}

.channel-gate__back:hover {
  color: var(--brand-ink);
}

@media (max-width: 720px) {
  .channel-gate {
    padding: 14px;
  }

  .channel-gate__panel {
    padding: 28px 20px 24px;
  }

  .channel-gate__title {
    font-size: 23px;
  }
}
</style>
