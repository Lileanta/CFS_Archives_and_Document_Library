/**
 * 信息库 → 站点数据 同步器
 *
 * 作者只维护 信息库/**\/*.txt，本脚本负责：
 *   1. 解析档头五段、权限栏、引用文件、正文、处置记录；
 *   2. 正文小标题、有序/无序列表、行内档号引用自动转成 Markdown；
 *   3. 生成 docs/archive/<流水号>.md；
 *   4. 从《术语对照表》生成 docs/.vitepress/theme/data/glossary.json；
 *   5. 从《进站必读》生成 docs/index.md（首页即强制阅读页）。
 *
 * 用法：node scripts/sync-corpus.mjs [--src 信息库] [--out docs]
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)))
const argv = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback
}

const SRC = path.resolve(ROOT, arg('src', '信息库'))
const DOCS = path.resolve(ROOT, arg('out', 'docs'))
const OUT = path.join(DOCS, 'archive')
const MANIFEST = path.join(OUT, '.sync-manifest.json')

const MARKER = '<!-- 由 scripts/sync-corpus.mjs 从 信息库 生成，请勿手改 -->'

// 维度表与站点共用同一份，RSS 生成器也读它，避免中文名在两处各写一遍
let TAXONOMY = { disciplines: [], sources: [], statuses: [] }
try {
  TAXONOMY = JSON.parse(
    fs.readFileSync(path.join(DOCS, '.vitepress', 'theme', 'data', 'taxonomy.json'), 'utf8')
  )
} catch {
  /* 维度表缺失时退化为裸码，不影响同步 */
}
const DISCIPLINE_NAME = new Map(TAXONOMY.disciplines.map((d) => [d.code, d.name]))
const SOURCE_NAME = new Map(TAXONOMY.sources.map((s) => [s.code, s.name]))
const STATUS_LABEL = new Map(TAXONOMY.statuses.map((s) => [s.key, s.label]))

/* ---------- 1. 解析 ---------- */

const FENCE = /^```[a-zA-Z]*\s*$/

function normalizeDashes(s) {
  // 原稿里成串的连字符是被压平的破折号
  return s.replace(/-{3,}/g, '——')
}

/** 表格分隔行常被写成 |——|——|，或被 normalizeDashes 压成破折号；还原成 Markdown 表头分隔 */
function repairTableSeparators(md) {
  return md.replace(/^(\s*)\|[\s:—–|-]+\|(\s*)$/gm, (line) => line.replace(/[—–]/g, '-'))
}

function parseDoc(file, raw) {
  let text = raw.replace(/\r\n/g, '\n').trim()
  if (!text) return null

  // 有的文件整篇包在 ```markdown 里
  const lines0 = text.split('\n')
  if (FENCE.test(lines0[0].trim()) && FENCE.test(lines0[lines0.length - 1].trim())) {
    text = lines0.slice(1, -1).join('\n').trim()
  }

  const lines = text.split('\n')
  const grab = (re) => {
    const m = text.match(re)
    return m ? m[1].trim() : ''
  }

  const code = normalizeDashes(grab(/^档头行[:：]\s*(.+)$/m))
  if (!code) return null

  const revision = grab(/^版号「(.+?)」/m)
  const readRaw = grab(/^可阅读权限[:：]\s*(.+)$/m)
  const read = readRaw.replace(/^【|】$/g, '').trim()
  const write = grab(/^可修正权限[:：]\s*(.+)$/m)
  const pollution = Number(grab(/^初始污染指数[:：]\s*([\d.]+)$/m) || 0)
  // 可选的 CMC 相位门槛：0–1，缺省 0 表示公开
  const cmcRaw = grab(/^\s*CMC\s*相位门槛[:：]\s*([\d.]+)/m)
  const cmcRequire = Math.max(0, Math.min(1, Number(cmcRaw) || 0))

  const refLine = grab(/^引用文件(.+)$/m)
  const refs = []
  if (refLine) {
    for (const m of refLine.matchAll(/\[(CFS-[^\]]+?)\]\s*[（(]([^）)]*)[）)]/g)) {
      refs.push({ code: m[1].trim(), title: m[2].trim() })
    }
    // 只有档号、没带简称的写法
    if (!refs.length) {
      for (const m of refLine.matchAll(/\[(CFS-[^\]]+?)\]/g)) refs.push({ code: m[1].trim() })
    }
  }

  // 正文起点
  const bodyStart = lines.findIndex((l) => l.trim() === '正文')
  if (bodyStart < 0) return null

  let i = bodyStart + 1
  const meta = {}
  const META_KEYS = ['名称', '条目类型', '层级', '分类码', '势力编码']
  for (; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    const m = line.match(/^([^\s:：]{2,6})[:：]\s*(.+)$/)
    if (m && META_KEYS.includes(m[1])) {
      meta[m[1]] = m[2].trim()
      continue
    }
    break
  }

  // 处置记录起点
  const recStart = lines.findIndex((l, idx) => idx > i && /^编写员[:：]/.test(l.trim()))
  const bodyLines = recStart > 0 ? lines.slice(i, recStart) : lines.slice(i)
  const recLines = recStart > 0 ? lines.slice(recStart) : []

  const rec = {}
  let currentKey = null
  for (const l of recLines) {
    const m = l.match(/^(编写员|编写时间|修改记录|协议|CMC\s?签名|备注|状态)[:：]\s*(.*)$/)
    if (m) {
      currentKey = m[1].replace(/\s/g, '')
      rec[currentKey] = m[2].trim()
    } else if (currentKey && l.trim()) {
      rec[currentKey] += '\n' + l.trim()
    }
  }

  // 学科码 / 来源码：档头行优先
  const seg = code.split('-')
  const discipline = meta['分类码'] || seg[1] || ''
  const source = meta['势力编码'] || seg[2] || ''

  return {
    file,
    code,
    revision,
    read: read || '公开',
    readLevel: /公开/.test(read) ? 'public' : 'restricted',
    write,
    pollution,
    cmcRequire,
    refs,
    title: normalizeDashes(meta['名称'] || path.basename(file, '.txt')),
    kind: meta['条目类型'] || '',
    tier: meta['层级'] || '',
    discipline,
    source,
    group: path.relative(SRC, file).split(path.sep).slice(1, -1).join('/'),
    body: bodyLines.join('\n'),
    rec,
  }
}

/* ---------- 2. 正文渲染 ---------- */

const H2 = /^[一二三四五六七八九十]+、/
const H3 = /^（[一二三四五六七八九十]+）/
const OL = /^\d+\.\s/
const UL = /^[-•·]\s/

const NOTE_START = /^【(戴琳德娜|莉莉安塔)注释】\s*$/
const NOTE_END = /^【注释结束】\s*$/

function noteKind(name) {
  return name === '戴琳德娜' ? 'dailinda' : 'lillianta'
}

/**
 * 把源稿里的注释标记切成独立区块：
 *   【戴琳德娜注释】 / 【莉莉安塔注释】 → dailinda / lillianta 容器
 *   【注释结束】 → 收束
 * 旧稿没有结束标记时，正文在处置记录前已被截断，按正文末尾收束。
 */
function splitNotes(body) {
  const lines = body.split('\n')
  const out = []
  let text = []
  let note = null

  const flushText = () => {
    const t = text.join('\n').trim()
    if (t) out.push({ body: t })
    text = []
  }
  const flushNote = () => {
    if (!note) return
    const t = note.lines.join('\n').trim()
    if (t) out.push({ kind: note.kind, body: t })
    note = null
  }

  for (const line of lines) {
    const trimmed = line.trim()
    const start = trimmed.match(NOTE_START)

    if (note) {
      if (NOTE_END.test(trimmed)) {
        flushNote()
      } else if (start) {
        // 没有结束标记又遇到下一段注释：前一节收在当前行之前
        flushNote()
        note = { kind: noteKind(start[1]), lines: [] }
      } else {
        note.lines.push(line)
      }
      continue
    }

    if (start) {
      flushText()
      note = { kind: noteKind(start[1]), lines: [] }
    } else if (!NOTE_END.test(trimmed)) {
      text.push(line)
    }
  }

  flushNote()
  flushText()
  return out
}

function renderNote(note, resolve) {
  const inner = renderPlainBody(note.body, resolve)
  if (!inner.trim()) return ''
  // 交给 config.mts 里的 markdown-it-container，复用已有的注释语义和样式
  return `::: ${note.kind}\n\n${inner}\n\n:::`
}

function renderBody(body, resolve) {
  return splitNotes(body)
    .map((segment) => (segment.kind ? renderNote(segment, resolve) : renderPlainBody(segment.body, resolve)))
    .filter(Boolean)
    .join('\n\n')
}

function renderPlainBody(body, resolve) {
  const paras = body
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+$/g, '').trim())
    .filter(Boolean)

  const blocks = []
  for (const p of paras) {
    const first = p.split('\n')[0].trim()
    let type = 'p'
    if (H2.test(first)) type = 'h2'
    else if (H3.test(first)) type = 'h3'
    else if (OL.test(first)) type = 'ol'
    else if (UL.test(first)) type = 'ul'

    const prev = blocks[blocks.length - 1]
    if (prev && prev.type === type && (type === 'ol' || type === 'ul')) {
      prev.items.push(p)
      continue
    }
    blocks.push({ type, items: [p] })
  }

  return blocks
    .map((b) => {
      if (b.type === 'h2') return `## ${linkify(normalizeDashes(b.items[0]), resolve)}`
      if (b.type === 'h3') return `### ${linkify(normalizeDashes(b.items[0]), resolve)}`
      if (b.type === 'ol') {
        return b.items
          .map((item, idx) => {
            const lines = item.split('\n')
            lines[0] = lines[0].replace(/^\d+\.\s/, '')
            const head = `${idx + 1}. ${linkify(normalizeDashes(lines[0]), resolve)}`
            return [head, ...lines.slice(1).map((l) => linkify(normalizeDashes(l), resolve))].join('\n')
          })
          .join('\n')
      }
      if (b.type === 'ul') {
        return b.items
          .map((item) => {
            const lines = item.split('\n')
            lines[0] = lines[0].replace(/^[-•·]\s/, '')
            const head = `- ${linkify(normalizeDashes(lines[0]), resolve)}`
            return [head, ...lines.slice(1).map((l) => linkify(normalizeDashes(l), resolve))].join('\n')
          })
          .join('\n')
      }
      return repairTableSeparators(linkify(normalizeDashes(b.items[0]), resolve))
    })
    .join('\n\n')
}

/** 行内档号引用 → 站内链接；反查不到条目的，做成「调阅受限」的可点标记 */
function linkify(text, resolve) {
  return text.replace(/\[(CFS-[^\]]+?)\]/g, (whole, code) => {
    const c = code.trim()
    const hit = resolve(c)
    if (hit) {
      return `<a class="xref" href="${hit}" title="调阅 ${c}">${c}</a>`
    }
    return `<span class="xref xref--void" role="button" tabindex="0" data-void="${c}" title="调阅受限">${c}</span>`
  })
}

/** 正文摘要：给 RSS 用，去掉标题与列表符号，压成一段纯文本 */
function summarize(raw, limit = 160) {
  const text = raw
    .replace(/^```[a-zA-Z]*\s*$/gm, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !H2.test(l) && !H3.test(l) && !OL.test(l) && !UL.test(l))
    .join(' ')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[(CFS-[^\]]+?)\]/g, '$1')
    .replace(/-{3,}/g, '——')
    .replace(/\s+/g, ' ')
    .trim()

  if (text.length <= limit) return text
  return text.slice(0, limit).replace(/[，。；、,.;\s]+$/, '') + '……'
}

/* ---------- 3. 主流程 ---------- */

function walk(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(dir, e.name)
    return e.isDirectory() ? walk(f) : f.endsWith('.txt') ? [f] : []
  })
}

const files = walk(SRC)
const docs = []
const skipped = []

for (const f of files) {
  const raw = fs.readFileSync(f, 'utf8')
  const doc = parseDoc(f, raw)
  if (doc) docs.push(doc)
  else skipped.push(path.relative(SRC, f))
}

// 流水号 → 文件名；冲突时加学科前缀
const used = new Map()
for (const d of docs) {
  const m = d.code.match(/([0-9a-z]{4,10}-\d{3})$/)
  d.slug = m ? m[1] : d.code.replace(/[^\w-]+/g, '_')
  if (used.has(d.slug)) {
    d.slug = `${d.discipline}-${d.slug}`.toLowerCase()
  }
  used.set(d.slug, d)
}

const byCode = new Map(docs.map((d) => [d.code, d]))
const bySerial = new Map()
for (const d of docs) {
  const m = d.code.match(/([0-9a-z]{4,10})-\d{3}$/)
  if (m && !bySerial.has(m[1])) bySerial.set(m[1], d)
}

/** 只认精确档号。分卷不同即是另一份档案，就近匹配会把读者引到错页上。 */
function resolveCode(code) {
  const exact = byCode.get(code)
  return exact ? `/archive/${exact.slug}.html` : null
}

/* 生成条目 */

fs.mkdirSync(OUT, { recursive: true })

const generated = []
for (const d of docs) {
  const fm = [
    '---',
    'layout: archive',
    `title: ${JSON.stringify(d.title)}`,
    `code: ${JSON.stringify(d.code)}`,
    `revision: ${JSON.stringify(d.revision || '1.00')}`,
    `read: ${JSON.stringify(d.read)}`,
    `readLevel: ${d.readLevel}`,
    `write: ${JSON.stringify(d.write)}`,
    `pollution: ${d.pollution.toFixed(2)}`,
    `cmcRequire: ${d.cmcRequire.toFixed(2)}`,
    `discipline: ${JSON.stringify(d.discipline)}`,
    `source: ${JSON.stringify(d.source)}`,
    d.kind ? `kind: ${JSON.stringify(d.kind)}` : 'kind: ""',
    d.tier ? `tier: ${JSON.stringify(d.tier)}` : 'tier: ""',
    `group: ${JSON.stringify(d.group)}`,
  ]
  if (d.refs.length) {
    fm.push('refs:')
    for (const r of d.refs) {
      fm.push(`  - code: ${JSON.stringify(r.code)}`)
      if (r.title) fm.push(`    title: ${JSON.stringify(r.title)}`)
      const url = resolveCode(r.code)
      if (url) fm.push(`    url: ${JSON.stringify(url)}`)
    }
  } else {
    fm.push('refs: []')
  }
  fm.push(
    `author: ${JSON.stringify(d.rec['编写员'] || '')}`,
    `authored: ${JSON.stringify(d.rec['编写时间'] || '')}`,
    `modified: ${JSON.stringify(d.rec['修改记录'] || '无')}`,
    `protocol: ${JSON.stringify(d.rec['协议'] || '无')}`,
    `cmc: ${JSON.stringify(d.rec['CMC签名'] || '')}`,
    `remark: ${JSON.stringify(d.rec['备注'] || '')}`,
    `status: ${JSON.stringify(recStatus(d.rec['状态'] || '静默'))}`,
    // 术语表本身就是词典，整页 82 个词都挂浮窗只是噪音
    ...(/术语对照表/.test(d.title) ? ['noTerms: true'] : []),
    '---',
    MARKER,
    ''
  )

  const body = renderBody(d.body, resolveCode)
  const file = path.join(OUT, `${d.slug}.md`)
  fs.writeFileSync(file, [...fm, body, ''].join('\n'), 'utf8')
  generated.push(`${d.slug}.md`)
}

/* RSS 语料：条目元数据 + 摘要 + 源文件真实修改时间
   档案里的编写时间是虚构时标（T5 LY …），订阅源需要真实时间，
   所以这里记下源 txt 的 mtime；有 git 仓库时 gen-feed 会优先取提交时间。 */

const corpus = {
  generatedAt: new Date().toISOString(),
  entries: docs.map((d) => {
    const status = recStatus(d.rec['状态'] || '静默')
    return {
      slug: d.slug,
      url: `/archive/${d.slug}.html`,
      title: d.title,
      code: d.code,
      discipline: d.discipline,
      disciplineName: DISCIPLINE_NAME.get(d.discipline) || d.discipline,
      source: d.source,
      sourceName: SOURCE_NAME.get(d.source) || d.source,
      kind: d.kind,
      tier: d.tier,
      group: d.group,
      status,
      statusLabel: STATUS_LABEL.get(status) || status,
      revision: d.revision || '1.00',
      authored: d.rec['编写时间'] || '',
      author: d.rec['编写员'] || '',
      modified: d.rec['修改记录'] || '无',
      readLevel: d.readLevel,
      pollution: d.pollution,
      cmcRequire: d.cmcRequire,
      summary: summarize(d.body),
      sourcePath: path.relative(path.resolve(SRC, '..'), d.file).split(path.sep).join('/'),
      sourceMtime: fs.statSync(d.file).mtime.toISOString(),
    }
  }),
}
const corpusTarget = path.join(DOCS, '.vitepress', 'theme', 'data', 'corpus.json')
fs.mkdirSync(path.dirname(corpusTarget), { recursive: true })
fs.writeFileSync(corpusTarget, JSON.stringify(corpus, null, 2) + '\n', 'utf8')

function recStatus(raw) {
  const map = {
    静默: 'silent',
    活跃: 'active',
    争议: 'disputed',
    遗失: 'lost',
    投稿: 'submitted',
    silent: 'silent',
    active: 'active',
    disputed: 'disputed',
    lost: 'lost',
    submitted: 'submitted',
  }
  return map[raw.trim()] || 'silent'
}

/* 术语表 */

function buildGlossary() {
  const t = docs.find((d) => /术语对照表/.test(d.title))
  if (!t) return null
  const entries = []
  const byLabel = new Map()
  let section = ''

  for (const line of t.body.split('\n')) {
    const s = line.trim()
    if (/^[一二三四五六七八九十]+、/.test(s)) {
      section = s.replace(/^[一二三四五六七八九十]+、/, '')
      continue
    }
    const m = s.match(/^[-•·]\s*(.+?)[:：](.+)$/)
    if (!m) continue

    const labels = m[1]
      .split(/[／/]/)
      .map((x) => x.trim())
      .filter(Boolean)
    const rest = m[2].trim()

    const refMatch = rest.match(/详见\s*\[(CFS-[^\]]+?)\]/)
    const link = refMatch ? resolveCode(refMatch[1]) : null
    const code = refMatch ? refMatch[1] : null
    const summary = rest
      .replace(/详见\s*\[[^\]]+\]。?/, '')
      .replace(/[。；]\s*$/, '')
      .trim()

    const key = labels[0]
      .toLowerCase()
      .replace(/[^\w\u4e00-\u9fa5]/g, '')
    for (const label of labels) byLabel.set(label, key)
    entries.push({
      k: key,
      term: labels[0],
      aliases: labels.slice(1),
      summary: summary.endsWith('。') ? summary : `${summary}。`,
      link,
      code,
      section,
      // 「宇宙与空间」一节整体归 COS；术语表页面本身仍署 ADM
      discipline: section === '宇宙与空间' ? 'COS' : null,
    })
  }

  const out = { generatedFrom: t.code, terms: entries }
  const target = path.join(DOCS, '.vitepress', 'theme', 'data', 'glossary.json')
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, JSON.stringify(out, null, 2) + '\n', 'utf8')
  return { count: entries.length, target, byLabel: byLabel.size }
}

const gl = buildGlossary()

/* 首页 = 入站拦截层（进站必读）+ 归档入口 */

function buildHome() {
  const d = docs.find((x) => /进站必读/.test(x.title))
  if (!d) return null
  const body = renderBody(d.body, resolveCode)
  const md = [
    '---',
    'layout: terminal',
    'title: 对外档室网络分室',
    `code: ${JSON.stringify(d.code)}`,
    'editor: 戴琳德娜',
    '---',
    MARKER,
    '',
    '::: gate',
    body,
    ':::',
    '',
    '<FeaturedDocs />',
    '',
    '## 档室索引',
    '',
    '按学科码与来源码双维归档。带底色的交叉点为已落章条目，数字为该交叉点条目数；单篇直接调阅，多篇展开清单。',
    '',
    '<CatalogGrid />',
    '',
    '## 最新落章',
    '',
    '按编写时间倒序。仅列出已公开且未标为投稿的条目。',
    '',
    '<RecentFiles :take="10" />',
    '',
    '<p class="feed-sub">更新订阅：本档室的落章与修订以 RSS 2.0 发布。<a class="feed-link" href="/feed.xml">订阅 /feed.xml</a></p>',
    '',
  ].join('\n')
  fs.writeFileSync(path.join(DOCS, 'index.md'), md, 'utf8')
  return d.slug
}

const home = buildHome()

/* 清理上一轮生成、本轮已不存在的内容 */

if (fs.existsSync(MANIFEST)) {
  try {
    const prev = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
    for (const f of prev.files || []) {
      if (!generated.includes(f)) {
        const p = path.join(OUT, f)
        if (fs.existsSync(p)) fs.unlinkSync(p)
      }
    }
  } catch {
    /* 清单损坏则跳过 */
  }
}
fs.writeFileSync(MANIFEST, JSON.stringify({ files: generated }, null, 2), 'utf8')

/* 报告 */

console.log(`信息库：${files.length} 个 .txt，收录 ${docs.length} 篇`)
if (skipped.length) {
  console.log(`跳过（空文件或缺少档头行）：`)
  for (const s of skipped) console.log('   -', s)
}
const byDiscipline = {}
for (const d of docs) byDiscipline[d.discipline] = (byDiscipline[d.discipline] || 0) + 1
console.log('学科分布：', Object.entries(byDiscipline).map(([k, v]) => `${k}×${v}`).join('  '))
if (gl) console.log(`术语表：${gl.count} 条（含别名 ${gl.byLabel} 个标签）已写入 ${path.relative(ROOT, gl.target)}`)
console.log(`RSS 语料：${corpus.entries.length} 条（含摘要与源文件时间）已写入 ${path.relative(ROOT, corpusTarget)}`)
if (home) console.log(`首页：由《进站必读》生成（${home}）`)
