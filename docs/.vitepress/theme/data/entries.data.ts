import { createContentLoader } from 'vitepress'
import { statusKey, timeKey } from '../lib/archive'

export interface ArchiveEntry {
  url: string
  slug: string
  title: string
  code: string
  discipline: string
  source: string
  kind: string
  tier: string
  group: string
  status: string
  statusLabel: string
  pollution: number
  revision: string
  authored: string
  readLevel: string
  cmcRequire: number
  sortKey: number
}

declare const data: ArchiveEntry[]
export { data }

/**
 * 扫描 archive/ 下全部条目，构建期生成索引数据。
 * 条目由 scripts/sync-corpus.mjs 从 信息库/*.txt 生成，不要手改。
 */
export default createContentLoader<ArchiveEntry[]>('archive/*.md', {
  transform(raw) {
    return raw
      .filter((page) => page.frontmatter?.layout === 'archive')
      .map((page): ArchiveEntry => {
        const fm = page.frontmatter as Record<string, any>
        const slug = page.url.replace(/^\/archive\//, '').replace(/\.html$/, '')
        return {
          url: page.url,
          slug,
          title: fm.title ?? slug,
          code: fm.code ?? '',
          discipline: fm.discipline ?? '',
          source: fm.source ?? '',
          kind: fm.kind ?? '',
          tier: fm.tier ?? '',
          group: fm.group ?? '',
          status: statusKey(fm.status),
          statusLabel: String(fm.status ?? '静默'),
          pollution: Number(fm.pollution ?? 0),
          revision: String(fm.revision ?? '—'),
          authored: String(fm.authored ?? ''),
          readLevel: fm.readLevel ?? 'public',
          cmcRequire: Number(fm.cmcRequire ?? 0),
          sortKey: timeKey(fm.authored),
        }
      })
      .sort((a, b) => b.sortKey - a.sortKey)
  },
})
