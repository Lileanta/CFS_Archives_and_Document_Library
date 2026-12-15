export interface ReadingEntry {
  url: string
  title: string
  code: string
  discipline: string
  source: string
  progress: number
  readCount: number
  lastReadAt: number
}

export interface ReadingMeta {
  url: string
  title: string
  code: string
  discipline: string
  source: string
}

const KEY = 'cfs-reading-trail-v1'
const MAX_ENTRIES = 40

function canStore() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function normalize(raw: unknown): ReadingEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const url = String(item.url ?? '')
  if (!url) return null
  const progress = Number(item.progress ?? 0)
  return {
    url,
    title: String(item.title ?? ''),
    code: String(item.code ?? ''),
    discipline: String(item.discipline ?? ''),
    source: String(item.source ?? ''),
    progress: Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0,
    readCount: Math.max(1, Number(item.readCount ?? 1) || 1),
    lastReadAt: Number.isFinite(Number(item.lastReadAt)) ? Number(item.lastReadAt) : 0,
  }
}

function load(): ReadingEntry[] {
  if (!canStore()) return []
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalize)
      .filter((item): item is ReadingEntry => item !== null)
      .sort((a, b) => b.lastReadAt - a.lastReadAt)
      .slice(0, MAX_ENTRIES)
  } catch {
    return []
  }
}

function persist(entries: ReadingEntry[]) {
  if (!canStore()) return
  try {
    window.localStorage.setItem(KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)))
  } catch {
    /* 隐私模式或存储已满：本次阅读仍然可读，只是不落盘 */
  }
}

export function getReadingHistory(): ReadingEntry[] {
  return load()
}

export function getReadingEntry(url: string): ReadingEntry | null {
  return load().find((entry) => entry.url === url) ?? null
}

export function recordReading(meta: ReadingMeta): ReadingEntry {
  const entries = load()
  const old = entries.find((entry) => entry.url === meta.url)
  const entry: ReadingEntry = {
    ...meta,
    progress: old?.progress ?? 0,
    readCount: (old?.readCount ?? 0) + 1,
    lastReadAt: Date.now(),
  }
  persist([entry, ...entries.filter((item) => item.url !== meta.url)])
  return entry
}

export function saveReadingProgress(url: string, progress: number): ReadingEntry | null {
  const entries = load()
  const index = entries.findIndex((entry) => entry.url === url)
  if (index < 0) return null
  const p = Math.max(0, Math.min(1, Number(progress) || 0))
  entries[index] = { ...entries[index], progress: p, lastReadAt: Date.now() }
  entries.sort((a, b) => b.lastReadAt - a.lastReadAt)
  persist(entries)
  return entries.find((entry) => entry.url === url) ?? null
}

export function clearReadingHistory() {
  if (!canStore()) return
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

export function formatReadingTime(timestamp: number): string {
  if (!timestamp) return '—'
  const now = Date.now()
  const diff = Math.max(0, now - timestamp)
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return '刚刚'
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`
  const date = new Date(timestamp)
  const today = new Date()
  const sameYear = date.getFullYear() === today.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const dayOfMonth = String(date.getDate()).padStart(2, '0')
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  return sameYear ? `${month}-${dayOfMonth} ${time}` : `${date.getFullYear()}-${month}-${dayOfMonth}`
}
