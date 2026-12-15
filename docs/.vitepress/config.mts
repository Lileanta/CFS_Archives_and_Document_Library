import { defineConfig } from 'vitepress'
import container from 'markdown-it-container'
import type MarkdownIt from 'markdown-it'
import glossary from './theme/data/glossary.json'

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/* ------------------------------------------------------------------
   档案注释容器
   ------------------------------------------------------------------ */

function noteBlock(name: string, label: string, fallbackSub = '') {
  return {
    render(tokens: any[], idx: number) {
      const token = tokens[idx]
      if (token.nesting !== 1) return '</div></aside>\n'
      const raw = token.info.trim().slice(name.length).trim()
      const sub = raw || fallbackSub
      const subHtml = sub ? `<div class="note__sub">${escapeHtml(sub)}</div>` : ''
      return (
        `<aside class="note note--${name}">` +
        `<div class="note__label">${escapeHtml(label)}</div>` +
        subHtml +
        `<div class="note__body">\n`
      )
    },
  }
}

/* ------------------------------------------------------------------
   术语自动标注
   规则：
     · 每篇文档每个术语只标首次出现，避免满页虚线；
     · 长词优先（「源磁空间污染」先于「源磁空间」）；
     · 拉丁术语要求词边界，中文不需要；
     · 不进标题、不进链接内部、不进代码。
   术语与释义维护在 theme/data/glossary.json，加一条即可生效。
   ------------------------------------------------------------------ */

const WORD = /[A-Za-z0-9]/

interface Matcher {
  label: string
  key: string
}

const MATCHERS: Matcher[] = (() => {
  const list: Matcher[] = []
  for (const t of glossary.terms) {
    for (const label of [t.term, ...(t.aliases ?? [])]) {
      if (label) list.push({ label, key: t.k })
    }
  }
  return list.sort((a, b) => b.label.length - a.label.length)
})()

/** 显式标记用的查表：[[术语]] 或 [[别名]] */
const BY_LABEL = new Map<string, Matcher>()
for (const m of MATCHERS) BY_LABEL.set(m.label, m)

function annotate(s: string, seen: Set<string>): Array<string | Matcher> | null {
  const parts: Array<string | Matcher> = []
  let hit = false

  // 先切显式标记 [[…]]：作者指定即生效，不受「首次出现」限制
  const chunks = s.split(/(\[\[[^\]]{1,40}\]\])/g)
  for (const chunk of chunks) {
    const explicit = /^\[\[([^\]]{1,40})\]\]$/.exec(chunk)
    if (explicit) {
      const m = BY_LABEL.get(explicit[1].trim())
      if (m) {
        parts.push({ label: explicit[1].trim(), key: m.key })
        seen.add(m.key)
        hit = true
        continue
      }
      // 词表里没有：退回去掉方括号的原文，避免页面上出现 [[ ]]
      parts.push(explicit[1])
      hit = true
      continue
    }
    if (!chunk) continue
    const auto = autoAnnotate(chunk, seen)
    if (auto === null) parts.push(chunk)
    else {
      parts.push(...auto)
      hit = true
    }
  }

  return hit ? parts : null
}

function autoAnnotate(s: string, seen: Set<string>): Array<string | Matcher> | null {
  const parts: Array<string | Matcher> = []
  let last = 0
  let i = 0
  let hit = false

  while (i < s.length) {
    let matched: Matcher | null = null
    for (const m of MATCHERS) {
      if (seen.has(m.key)) continue
      if (!s.startsWith(m.label, i)) continue
      if (WORD.test(m.label[0])) {
        const before = s[i - 1]
        const after = s[i + m.label.length]
        if (before && WORD.test(before)) continue
        if (after && WORD.test(after)) continue
      }
      matched = m
      break
    }
    if (matched) {
      if (i > last) parts.push(s.slice(last, i))
      parts.push(matched)
      seen.add(matched.key)
      last = i + matched.label.length
      i = last
      hit = true
    } else {
      i += 1
    }
  }

  if (!hit) return null
  if (last < s.length) parts.push(s.slice(last))
  return parts
}

function termPlugin(md: MarkdownIt) {
  md.core.ruler.push('cfs_terms', (state) => {
    // parseInline 也走 core 链（frontmatter.title、容器标题都会用它）。
    // 那里插入 html_inline 会让 inferTitle 判定标题含 HTML 而丢弃标题，
    // 页面 <title> 就会退回站点名。只处理整篇文档。
    if ((state as any).inlineMode) return
    // 术语表这类页面自带词典属性，不需要再给每个词挂浮窗
    if ((state as any).env?.frontmatter?.noTerms) return

    const seen = new Set<string>()
    const tokens = state.tokens as any[]

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      if (token.type !== 'inline') continue
      const prev = tokens[i - 1]
      if (prev && prev.type === 'heading_open') continue
      const kids = token.children as any[]
      if (!kids) continue

      let linkDepth = 0
      let changed = false
      const out: any[] = []

      for (const kid of kids) {
        if (kid.type === 'link_open') {
          linkDepth += 1
          out.push(kid)
          continue
        }
        if (kid.type === 'link_close') {
          linkDepth -= 1
          out.push(kid)
          continue
        }
        if (kid.type !== 'text' || linkDepth > 0) {
          out.push(kid)
          continue
        }

        const parts = annotate(kid.content, seen)
        if (!parts) {
          out.push(kid)
          continue
        }

        changed = true
        for (const p of parts) {
          if (typeof p === 'string') {
            if (!p) continue
            const t = new (state as any).Token('text', '', 0)
            t.content = p
            out.push(t)
          } else {
            const t = new (state as any).Token('html_inline', '', 0)
            t.content = `<span class="term" data-t="${escapeHtml(p.key)}" tabindex="0" role="button">${escapeHtml(p.label)}</span>`
            out.push(t)
          }
        }
      }

      if (changed) token.children = out
    }
  })
}

export default defineConfig({
  lang: 'zh-CN',
  title: '中启星对外档室',
  titleTemplate: ':title',
  description:
    '中启星（CFS·Center Firing Star）对外档室 · 极能宇宙综合档案 · 公开查阅终端',
  appearance: false,
  cleanUrls: false,
  lastUpdated: false,
  metaChunk: true,

  head: [
    ['link', { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }],
    [
      'link',
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: '中启星对外档室 · 更新订阅',
        href: '/feed.xml',
      },
    ],
    ['meta', { name: 'robots', content: 'index,follow' }],
    ['meta', { name: 'color-scheme', content: 'light dark' }],
    ['meta', { name: 'theme-color', content: '#2E75B6' }],
    // 首屏先定照明，避免闪白；与 ThemeToggle 共用同一存储键
    // 首页同时先定入站拦截层状态，避免「先闪一下档室再跳脸」
    [
      'script',
      {},
      `(function(){try{var s=localStorage.getItem('cfs-theme');var d=s==='dark'||(s!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){document.documentElement.dataset.theme='light';}try{if(/(\\/|index\\.html)$/.test(location.pathname)){var g='open';try{if(sessionStorage.getItem('cfs-gate')==='done'||localStorage.getItem('cfs-gate-seen')==='1')g='done';}catch(e2){}document.documentElement.dataset.gate=g;}}catch(e){}})();`,
    ],
    // 首页开场：仅首屏、每会话一次；深链与站内跳转不重播。
    // 默认隐藏，脚本先定状态后再显示，避免先闪一下正文。
    [
      'script',
      {},
      `(function(){try{var home=/(\\/|index\\.html)$/.test(location.pathname);if(!home)return;var run=true;try{run=sessionStorage.getItem('cfs-boot')!=='done';}catch(e){}if(!run)return;document.documentElement.dataset.boot='run';setTimeout(function(){if(document.documentElement.dataset.boot==='run'&&!document.documentElement.dataset.bootMounted){document.documentElement.dataset.boot='failed';}},15000);}catch(e){}})();`,
    ],
  ],

  markdown: {
    config(md: MarkdownIt) {
      md.use(container, 'dailinda', noteBlock('dailinda', '戴琳德娜注释'))
      md.use(
        container,
        'lillianta',
        noteBlock('lillianta', '莉莉安塔注释', '中启星监控系统 · 数据分析节点')
      )
      md.use(container, 'dialogue', noteBlock('dialogue', '内部评论区'))
      // 入站拦截层：进站必读以覆盖层呈现，未签收前不显示档室入口
      md.use(container, 'gate', {
        render(tokens: any[], idx: number) {
          if (tokens[idx].nesting === 1) {
            return (
              '<div class="gate" id="cfs-gate">' +
              '<div class="gate__inner">' +
              '<div class="gate__head">' +
              '<span class="gate__brand">中启星 · 对外档室 · 网络分室</span>' +
              '<span class="gate__kicker">进站必读 · 强制展示</span>' +
              '</div>' +
              '<i class="gate__bar" data-bar></i>' +
              '<div class="gate__scroll">' +
              '<div class="terminal gate__doc">\n'
            )
          }
          return (
            '</div></div>' +
            '<div class="gate__foot">' +
            '<span class="gate__hint" data-hint>向下滚动至末尾以签收，或选择「已阅，跳过」</span>' +
            '<div class="gate__actions">' +
            '<button class="gate__btn gate__btn--skip" type="button" data-skip>已阅，跳过</button>' +
            '<button class="gate__btn" type="button" data-ack disabled>已阅 · 进入档室</button>' +
            '</div>' +
            '</div></div></div>\n'
          )
        },
      })
      md.use(container, 'enum', {
        render(tokens: any[], idx: number) {
          return tokens[idx].nesting === 1 ? '<div class="enum">\n' : '</div>\n'
        },
      })

      // 所有表格加一层横向滚动容器：窄屏下表格内部滚动，不撑破版面
      md.renderer.rules.table_open = (tokens, idx, options, _env, self) =>
        '<div class="table-wrap">' + self.renderToken(tokens, idx, options)
      md.renderer.rules.table_close = (tokens, idx, options, _env, self) =>
        self.renderToken(tokens, idx, options) + '</div>'

      termPlugin(md)
    },
  },

  // 自定义根 Layout，不继承默认主题的导航/侧栏/英文界面文案
  themeConfig: {
    outline: false,
  },
})
