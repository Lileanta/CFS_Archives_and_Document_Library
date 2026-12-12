import { ref } from 'vue'

/**
 * CMC 相位临时证书
 *
 * 证书只存在 sessionStorage：本标签页有效，30 分钟后过期。
 * 门禁是仪式性的客户端锁（与入站拦截层同一套思路），不是安全边界。
 */

export interface CmcCert {
  serial: string
  phase: number
  issuedAt: number
  expiresAt: number
  method: string
  fingerprint: string
  threshold: number
}

const KEY = 'cfs-cmc-cert'
export const CMC_TTL = 30 * 60 * 1000

function readStored(): CmcCert | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const cert = JSON.parse(raw) as CmcCert
    if (!cert || typeof cert.expiresAt !== 'number' || cert.expiresAt <= Date.now()) {
      sessionStorage.removeItem(KEY)
      return null
    }
    return cert
  } catch {
    return null
  }
}

/** 客户端初始化时恢复；SSR 下为 null */
export const cmcCert = ref<CmcCert | null>(readStored())

export function hasClearance(): boolean {
  const cert = cmcCert.value
  return Boolean(cert && cert.expiresAt > Date.now())
}

export function grantCert(cert: CmcCert): void {
  cmcCert.value = cert
  try {
    sessionStorage.setItem(KEY, JSON.stringify(cert))
  } catch {
    /* 隐私模式：本次仍然放行 */
  }
}

export function revokeCert(): void {
  cmcCert.value = null
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* 忽略 */
  }
}

function randomTag(): string {
  return Math.random().toString(36).slice(2, 6).toUpperCase()
}

/**
 * 相位纯度由手势表现生成，只是仪式数据；
 * 放行判定是二元的——检测通过即签发本会话通用的临时证书。
 */
export function createCert(options: { threshold: number; duration: number; segments: number }): CmcCert {
  const speed = Math.max(0, Math.min(1, 1 - options.duration / 15000))
  const precision = Math.min(1, options.segments / 3)
  const base = options.threshold > 0 ? Math.max(0.86, options.threshold) : 0.84
  const phase = Math.min(0.99, base + speed * 0.07 + precision * 0.04)
  const now = Date.now()

  return {
    serial: `CMC-T-${now.toString(36).toUpperCase()}-${randomTag()}`,
    phase: Math.round(phase * 1000) / 1000,
    issuedAt: now,
    expiresAt: now + CMC_TTL,
    method: '临时数据串 · 手势校准',
    fingerprint: `CE-${randomTag()}-${randomTag()}`,
    threshold: options.threshold,
  }
}
