/**
 * 档室常量与解析工具 · 归档格式总规·修订八版
 * 档头五段： 编纂方 - 学科码 - 来源码 - 时间 - 流水号
 *   例：CFS-PHY-pub-T5 LY 4812-204-110110-001
 * 维度表在 theme/data/taxonomy.json（同步器读同一份，RSS 生成器用同步出的语料），
 * 改那一处即可调整全站索引维度，无需触碰任何条目文件。
 */

import taxonomy from '../data/taxonomy.json'

export interface DisciplineDef {
  code: string
  name: string
}

/** 学科码：决定由哪个科的编史官审读 */
export const DISCIPLINES: DisciplineDef[] = taxonomy.disciplines

export interface SourceDef {
  code: string
  name: string
  note: string
}

/** 来源码：这话是从谁嘴里说出来的 */
export const SOURCES: SourceDef[] = taxonomy.sources

export interface StatusDef {
  key: string
  label: string
  note: string
}

export const STATUSES: StatusDef[] = taxonomy.statuses

export function statusKey(raw?: string): string {
  if (!raw) return 'silent'
  const v = String(raw).trim()
  const hit = STATUSES.find((s) => s.key === v.toLowerCase() || s.label === v)
  return hit ? hit.key : 'silent'
}

export function statusLabel(raw?: string): string {
  const key = statusKey(raw)
  return STATUSES.find((s) => s.key === key)!.label
}

export function disciplineName(code?: string): string {
  return DISCIPLINES.find((d) => d.code === code)?.name ?? '未归类'
}

export function sourceName(code?: string): string {
  return SOURCES.find((s) => s.code === code)?.name ?? '未标注'
}

/** 从档头行里取学科码与来源码（第 2、3 段） */
export function splitCode(code?: string): { discipline: string; source: string } {
  const seg = String(code ?? '').split('-')
  return { discipline: seg[1] ?? '', source: seg[2] ?? '' }
}

/**
 * 时标解析：`T5 LY 4812-240` → 4812 * 1000 + 240
 * 兼容小写 yl、半角空格缺失。解析失败返回 0，条目仍在索引里，只是排序靠后。
 */
export function timeKey(raw?: string | null): number {
  if (!raw) return 0
  const m = String(raw).match(/T\s*\d+\s*[Ll][Yy]\s*(\d{3,5})\s*[-–—]\s*(\d{1,3})/)
  if (!m) return 0
  return Number(m[1]) * 1000 + Number(m[2])
}

export function formatTime(raw?: string | null): string {
  return raw ? String(raw).replace(/\s+/g, ' ').trim() : '未标注'
}

/** 引用文件既可能是纯档头码，也可能是 {code,title} 对象 */
export interface RefEntry {
  code: string
  title?: string
  url?: string
}

export function normalizeRefs(input: unknown): RefEntry[] {
  if (!input) return []
  const arr = Array.isArray(input) ? input : [input]
  return arr
    .map((item): RefEntry | null => {
      if (typeof item === 'string') {
        const m = item.match(/^(.*?)\s*[（(]([^）)]*)[）)]\s*$/)
        return m ? { code: m[1].trim(), title: m[2].trim() } : { code: item.trim() }
      }
      if (item && typeof item === 'object') {
        const o = item as Record<string, unknown>
        if (o.code) {
          return {
            code: String(o.code),
            title: o.title ? String(o.title) : undefined,
            url: o.url ? String(o.url) : undefined,
          }
        }
      }
      return null
    })
    .filter((x): x is RefEntry => Boolean(x && x.code))
}

/** 档头行 → 站内路由：CFS-…-110133-001 → /archive/110133-001 */
export function codeToSlug(code: string): string | null {
  const m = String(code)
    .trim()
    .match(/([0-9a-z]{4,10})-(\d{3})$/)
  return m ? `${m[1]}-${m[2]}` : null
}
