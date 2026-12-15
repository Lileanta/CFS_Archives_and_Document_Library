<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Content, useData, withBase } from 'vitepress'
import ChannelGate from '../components/ChannelGate.vue'

const { frontmatter: fm } = useData()

const permission = computed(() =>
  String(fm.value['可阅读权限'] ?? fm.value.permission ?? '公开')
)
const restricted = computed(() => /中启星本部成员|受限/.test(permission.value))
const channelId = computed(() => String(fm.value.channel ?? 'IC-00'))
const channelName = computed(() => String(fm.value.channelName ?? fm.value.title ?? '内部频道'))
const updated = computed(() => String(fm.value.updated ?? '—'))
const online = computed(() =>
  Array.isArray(fm.value.online) ? fm.value.online.map((x: unknown) => String(x)) : []
)
const messages = computed(() =>
  (Array.isArray(fm.value.messages) ? fm.value.messages : []).map((m: Record<string, unknown>) => ({
    from: String(m.from ?? '未知'),
    time: String(m.time ?? ''),
    text: String(m.text ?? ''),
  }))
)

const channels = [
  { id: 'IC-01', name: '杂谈', path: '/channel/ic-01.html', permission: '公开' },
  { id: 'IC-02', name: '外勤监测', path: '/channel/ic-02.html', permission: '受限' },
]

const gateLocked = ref(restricted.value)
const storageKey = computed(() => `cfs-channel-${channelId.value}`)

function unlock() {
  gateLocked.value = false
  try {
    sessionStorage.setItem(storageKey.value, 'verified')
  } catch {
    /* 隐私模式：本次仍然放行 */
  }
}

onMounted(() => {
  if (!restricted.value) return
  let verified = false
  try {
    verified = sessionStorage.getItem(storageKey.value) === 'verified'
  } catch {
    /* 读取失败则按未验证处理 */
  }
  if (verified) gateLocked.value = false
  else document.documentElement.dataset.channelGate = 'open'
})

watch(gateLocked, (locked) => {
  if (locked) document.documentElement.dataset.channelGate = 'open'
  else document.documentElement.removeAttribute('data-channel-gate')
})

onBeforeUnmount(() => {
  document.documentElement.removeAttribute('data-channel-gate')
})

const COLORS = [
  '#4d6b86',
  '#6b7f63',
  '#866b5c',
  '#75637b',
  '#5d7b78',
  '#7a6a52',
  '#5f6b8b',
  '#8a6262',
]

function color(name: string) {
  let hash = 0
  for (const ch of String(name)) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  return COLORS[hash % COLORS.length]
}

function initial(name: string) {
  const clean = String(name)
    .replace(/^@/, '')
    .replace(/[^\u4e00-\u9fa5A-Za-z]/g, '')
  return clean.slice(0, 1) || '?'
}

const MENTION = /(@[A-Za-z0-9_\u4e00-\u9fa5·-]+)/g

function parts(text: string) {
  return String(text)
    .split(MENTION)
    .filter(Boolean)
    .map((part) => ({ text: part, mention: part.startsWith('@') }))
}
</script>

<template>
  <div class="channel-shell">
    <Transition name="ch-gate">
      <ChannelGate
        v-if="restricted && gateLocked"
        :channel="channelId"
        :title="String(fm.title ?? channelName)"
        :permission="permission"
        @enter="unlock"
      />
    </Transition>

    <div class="channel-page" :inert="restricted && gateLocked ? '' : undefined">
      <aside class="channel-side" aria-label="内部频道列表">
        <p class="channel-side__kicker">内部频道 / INTERNAL</p>
        <nav class="channel-side__nav">
          <a
            v-for="c in channels"
            :key="c.id"
            class="channel-side__link"
            :class="{ 'is-active': c.id === channelId }"
            :href="withBase(c.path)"
            :aria-current="c.id === channelId ? 'page' : undefined"
          >
            <span class="channel-side__id">{{ c.id }}</span>
            <span class="channel-side__name">{{ c.name }}</span>
            <span class="channel-side__perm">{{ c.permission }}</span>
          </a>
        </nav>
        <a class="channel-side__back" :href="withBase('/')">← 对外档室</a>
      </aside>

      <main class="channel-main">
        <header class="channel-head">
          <div class="channel-head__title">
            <p class="channel-kicker">INTERNAL CHANNEL / {{ channelId }}</p>
            <h1>{{ channelName }}</h1>
            <p class="channel-perm">
              <span>{{ restricted ? '受限' : '公开' }}</span>
              <template v-if="restricted"> · {{ permission }}</template>
            </p>
          </div>
          <dl class="channel-meta">
            <div>
              <dt>频道编号</dt>
              <dd>{{ channelId }}</dd>
            </div>
            <div>
              <dt>在线</dt>
              <dd class="channel-online">
                <span v-for="name in online" :key="name">
                  <i :style="{ background: color(name) }" />{{ name }}
                </span>
              </dd>
            </div>
            <div>
              <dt>最后更新</dt>
              <dd>{{ updated }}</dd>
            </div>
          </dl>
        </header>

        <div class="channel-intro">
          <Content />
        </div>

        <section class="channel-feed" aria-label="消息流">
          <header class="channel-feed__head">
            <span>消息流 / MESSAGE LOG</span>
            <span>{{ messages.length }} 条</span>
          </header>
          <ol class="channel-feed__list">
            <li v-for="(m, i) in messages" :key="`${m.from}-${i}`" class="ch-msg">
              <span class="ch-msg__avatar" :style="{ background: color(m.from) }">
                {{ initial(m.from) }}
              </span>
              <div class="ch-msg__body">
                <div class="ch-msg__head">
                  <strong>{{ m.from }}</strong>
                  <time>{{ m.time }}</time>
                </div>
                <p class="ch-msg__text">
                  <template v-for="(part, j) in parts(m.text)" :key="j">
                    <span v-if="part.mention" class="ch-mention">{{ part.text }}</span>
                    <template v-else>{{ part.text }}</template>
                  </template>
                </p>
              </div>
            </li>
          </ol>
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
.channel-shell {
  width: 100%;
}

.channel-page {
  display: grid;
  grid-template-columns: 188px minmax(0, 1fr);
  gap: 34px;
  align-items: start;
}

.channel-side {
  position: sticky;
  top: 82px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-right: 22px;
  border-right: 1px solid var(--line);
}

.channel-side__kicker {
  margin: 0;
  font: 9px/1.3 var(--mono);
  letter-spacing: 0.18em;
  color: var(--ink-3);
}

.channel-side__nav {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.channel-side__link {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: baseline;
  gap: 7px;
  padding: 8px 9px;
  border-left: 2px solid transparent;
  color: var(--ink-2);
  text-decoration: none;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.channel-side__link:hover {
  background: var(--brand-wash);
}

.channel-side__link.is-active {
  border-left-color: var(--brand);
  background: var(--brand-wash);
}

.channel-side__id {
  font: 9px/1 var(--mono);
  letter-spacing: 0.08em;
  color: var(--ink-3);
}

.channel-side__link.is-active .channel-side__id {
  color: var(--brand-ink);
}

.channel-side__name {
  font: 500 13px/1.35 var(--serif);
  color: var(--ink);
}

.channel-side__perm {
  font: 8px/1.4 var(--mono);
  color: var(--ink-3);
}

.channel-side__back {
  /* 侧栏唯一的出口链接：热区垫到 36px，视觉位置不变 */
  margin-top: 2px;
  padding: 11px 0;
  font: 9.5px/1.5 var(--mono);
  letter-spacing: 0.06em;
  color: var(--ink-3);
  text-decoration: none;
  transition: color 0.16s ease;
}

.channel-side__back:hover,
.channel-side__back:focus-visible {
  color: var(--brand-ink);
  outline: none;
}

.channel-main {
  min-width: 0;
}

.channel-head {
  padding: 0 0 18px;
  border-bottom: 1px solid var(--line);
}

.channel-kicker {
  margin: 0 0 9px;
  font: 9px/1.3 var(--mono);
  letter-spacing: 0.2em;
  color: var(--ink-3);
}

.channel-head h1 {
  margin: 0;
  padding: 0;
  border: 0;
  font: 500 30px/1.35 var(--serif);
  letter-spacing: 0.1em;
  color: var(--ink);
}

.channel-perm {
  margin: 8px 0 0;
  font: 10px/1.5 var(--mono);
  letter-spacing: 0.08em;
  color: var(--brand-ink);
}

.channel-meta {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px 28px;
  margin: 20px 0 0;
}

.channel-meta div {
  min-width: 0;
}

.channel-meta dt {
  margin: 0 0 4px;
  font: 8.5px/1.2 var(--mono);
  letter-spacing: 0.14em;
  color: var(--ink-3);
}

.channel-meta dd {
  margin: 0;
  font: 10px/1.6 var(--mono);
  color: var(--ink-2);
}

.channel-online {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
}

.channel-online span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.channel-online i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  flex: none;
}

.channel-intro {
  margin: 22px 0 0;
  padding: 0 0 20px;
  border-bottom: 1px solid var(--line);
  font: 13px/1.9 var(--serif);
  color: var(--ink-2);
}

.channel-intro :deep(p) {
  margin: 0 0 0.8em;
}

.channel-intro :deep(p:last-child) {
  margin-bottom: 0;
}

.channel-intro :deep(a) {
  color: var(--brand-ink);
}

.channel-feed {
  margin-top: 22px;
}

.channel-feed__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 0 0 10px;
  border-bottom: 1px solid var(--line-2);
  font: 9px/1.4 var(--mono);
  letter-spacing: 0.14em;
  color: var(--ink-3);
}

.channel-feed__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.ch-msg {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  gap: 14px;
  padding: 17px 0 18px;
  border-bottom: 1px solid var(--line-2);
}

.ch-msg__avatar {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  margin-top: 1px;
  color: #fff;
  font: 500 13px/1 var(--serif);
  letter-spacing: 0.02em;
  user-select: none;
}

.ch-msg__body {
  min-width: 0;
}

.ch-msg__head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 5px;
}

.ch-msg__head strong {
  font: 500 13px/1.4 var(--serif);
  letter-spacing: 0.04em;
  color: var(--ink);
}

.ch-msg__head time {
  font: 8.5px/1.4 var(--mono);
  letter-spacing: 0.04em;
  color: var(--ink-3);
}

.ch-msg__text {
  margin: 0;
  white-space: pre-wrap;
  font: 400 13.5px/1.9 var(--serif);
  color: var(--ink-2);
}

.ch-mention {
  color: var(--brand-ink);
  background: var(--brand-wash);
  border-bottom: 1px solid var(--brand);
  padding: 0 2px;
}

@media (max-width: 720px) {
  .channel-page {
    grid-template-columns: 1fr;
    gap: 18px;
  }

  .channel-side {
    position: static;
    padding: 0 0 14px;
    border-right: 0;
    border-bottom: 1px solid var(--line);
    gap: 11px;
  }

  .channel-side__nav {
    flex-direction: row;
    flex-wrap: wrap;
    gap: 5px;
  }

  .channel-side__link {
    grid-template-columns: auto auto;
    gap: 4px 7px;
    padding: 7px 8px;
    border-left: 2px solid transparent;
  }

  .channel-side__perm {
    grid-column: 1 / -1;
  }

  .channel-side__back {
    margin-top: 0;
  }

  .channel-head h1 {
    font-size: 24px;
  }

  .channel-meta {
    grid-template-columns: 1fr 1fr;
  }

  .channel-meta > div:last-child {
    grid-column: 1 / -1;
  }

  .ch-msg {
    grid-template-columns: 32px minmax(0, 1fr);
    gap: 10px;
    padding: 15px 0 16px;
  }

  .ch-msg__avatar {
    width: 30px;
    height: 30px;
    font-size: 12px;
  }

  .ch-msg__text {
    font-size: 13px;
    line-height: 1.85;
  }
}

.ch-gate-enter-active,
.ch-gate-leave-active {
  transition: opacity 0.4s ease;
}

.ch-gate-enter-from,
.ch-gate-leave-to {
  opacity: 0;
}
</style>
