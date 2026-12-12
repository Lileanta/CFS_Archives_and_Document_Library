/**
 * 生成 RSS 2.0 订阅源：docs/.vitepress/dist/feed.xml
 *
 * 语料来自 sync-corpus.mjs 写出的 theme/data/corpus.json（含摘要与源文件路径）。
 * 档案里的编写时间是虚构时标（T5 LY 4812-204），RSS 需要真实时间，因此：
 *   1. 有 git 仓库时取该源 txt 最后一次提交的时间（跨机器稳定）；
 *   2. 否则取源 txt 的 mtime；
 *   3. 都没有则退回构建时间。
 *
 * 站点地址优先级：环境变量 CFS_SITE_URL > site.config.json 的 url。
 * 用法：node scripts/gen-feed.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)))
const DIST = path.join(ROOT, 'docs/.vitepress/dist')
const CORPUS = path.join(ROOT, 'docs/.vitepress/theme/data/corpus.json')
const CONFIG = path.join(ROOT, 'site.config.json')

const config = JSON.parse(fs.readFileSync(CONFIG, 'utf8'))
const corpus = JSON.parse(fs.readFileSync(CORPUS, 'utf8'))

const siteUrl = String(process.env.CFS_SITE_URL || config.url || '').replace(/\/+$/, '')
if (!siteUrl) throw new Error('[feed] 缺少站点地址：请设置 site.config.json 的 url 或环境变量 CFS_SITE_URL')

const limit = Number(config.feed?.limit ?? 60)
const buildTime = new Date()

/* ---------- 时间 ---------- */

function findRepoRoot(start) {
  let dir = start
  for (let i = 0; i < 12; i++) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir
    const up = path.dirname(dir)
    if (up === dir) break
    dir = up
  }
  return null
}

const REPO = findRepoRoot(ROOT)
const gitCache = new Map()

function gitDate(relPath) {
  if (!REPO || !relPath) return null
  if (gitCache.has(relPath)) return gitCache.get(relPath)
  let out = null
  try {
    out =
      execFileSync('git', ['-C', REPO, 'log', '-1', '--format=%cI', '--', relPath], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 5000,
      }).trim() || null
  } catch {
    out = null
  }
  gitCache.set(relPath, out)
  return out
}

function entryDate(entry) {
  const iso = gitDate(entry.sourcePath) || entry.sourceMtime
  const date = iso ? new Date(iso) : null
  return date && !Number.isNaN(date.getTime()) ? date : buildTime
}

/* ---------- 文本 ---------- */

function xml(value) {
  return String(value ?? '')
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c])
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
}

function describe(entry) {
  const bits = [
    `档号 ${entry.code}`,
    `学科 ${entry.disciplineName}（${entry.discipline}）`,
    `来源 ${entry.sourceName}`,
    entry.kind ? `类型 ${entry.kind}` : '',
    entry.tier ? `层级 ${entry.tier}` : '',
    `版号「${entry.revision}」`,
    `状态 ${entry.statusLabel}`,
  ].filter(Boolean)

  const summary =
    Number(entry.cmcRequire ?? 0) > 0
      ? '该条目登记了 CMC 相位门槛，摘要不随订阅源发布；需临时证书调阅。'
      : entry.summary

  return `${bits.join(' · ')}。${summary}`
}

/* ---------- 条目 ---------- */

const items = corpus.entries
  .filter((entry) => entry.status !== 'submitted')
  .map((entry) => ({ ...entry, date: entryDate(entry) }))
  .sort((a, b) => b.date.getTime() - a.date.getTime())
  .slice(0, Number.isFinite(limit) && limit > 0 ? limit : 60)

const lastBuild = items[0]?.date ?? buildTime

const channel = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
  '  <channel>',
  `    <title>${xml(config.feed?.title || '中启星对外档室')}</title>`,
  `    <link>${xml(`${siteUrl}/`)}</link>`,
  `    <description>${xml(config.feed?.description || '')}</description>`,
  '    <language>zh-cn</language>',
  '    <copyright>《对外信息免费传播协议》</copyright>',
  `    <lastBuildDate>${lastBuild.toUTCString()}</lastBuildDate>`,
  `    <atom:link href="${xml(`${siteUrl}/feed.xml`)}" rel="self" type="application/rss+xml"/>`,
]

for (const entry of items) {
  const link = `${siteUrl}${entry.url}`
  channel.push(
    '    <item>',
    `      <title>${xml(entry.title)}</title>`,
    `      <link>${xml(link)}</link>`,
    `      <guid isPermaLink="true">${xml(link)}</guid>`,
    `      <pubDate>${entry.date.toUTCString()}</pubDate>`,
    `      <category>${xml(entry.disciplineName)}</category>`,
    `      <category>${xml(entry.sourceName)}</category>`,
    entry.author ? `      <dc:creator>${xml(entry.author)}</dc:creator>` : '',
    `      <description>${xml(describe(entry))}</description>`,
    '    </item>'
  )
}

channel.push('  </channel>', '</rss>', '')

const feed = channel.filter((line) => line !== '').join('\n')
fs.mkdirSync(DIST, { recursive: true })
fs.writeFileSync(path.join(DIST, 'feed.xml'), feed, 'utf8')

console.log(
  `[feed] ${items.length} 条 → ${path.relative(ROOT, path.join(DIST, 'feed.xml'))}（${siteUrl}，时间来源：${REPO ? 'git 提交时间 / mtime' : '源文件 mtime'}）`
)
