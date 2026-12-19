import elementsJson from '../data/elements.json'

/**
 * CMC 筛查小游戏的确定性引擎。
 *
 * 所有数据都由 1014 位 UID 或其哈希种子派生；不使用 Math.random。
 * 普通模式匹配 15 位元素码；cheat 模式匹配前 7 位。驭能签名是固定的 15 位码，
 * 两种模式都只取前 7 位匹配。
 */

export interface ElementData {
  z: number
  symbol: string
  name: string
  brief: string
  period: number
  group: number
  row: number
  col: number
  fBlock: boolean
  category: string
}

export const ELEMENTS = elementsJson as ElementData[]

export const UID_LENGTH = 1014
export const MAX_E = 12
/**
 * 当前上线简化模型的理论元素共振率（均匀 UID、每个元素码独立估算）。
 * 前 20 号元素：14/6 位；21–108 号：15/7 位；后 10 号（109–118）：16/8 位。
 * 该值用于页面顶部的理论概率展示，不参与判定。
 */
export const THEORETICAL_STANDARD_RATE = 2.891971107032987e-10
export const THEORETICAL_CHEAT_RATE = 0.028740635131692338
/**
 * UID 的 y 轴量化灵敏度。
 * 原始折线的纵向范围先做自动增益，再在 0–9 上循环多次，
 * 让采样框内的细小抖动也能跨越量化边界。
 */
export const UID_Y_CYCLES = 16
export const UID_Y_MIN_RANGE = 0.002
export const YUNENG_CODE = '999888777666555'
export const YUNENG_NAME = '驭能法师签名'
export const YUNENG_MATCH_LENGTH = 7

export type Source = 'main' | 'sub' | 'child'

export interface ElementCodeSet {
  byZ: Record<number, string>
  yunengCode: string
}

export interface ElementHitEvent {
  z: number
  source: Source
  e: number
  round: number
  uid: string
}

export interface ChainChild {
  uid: string
  hits: number[]
  yuneng: boolean
  chosen: boolean
}

export interface ChainGeneration {
  level: number
  parentUid: string
  children: ChainChild[]
  firstHitIndex: number
}

export interface ChainResult {
  e: number
  rootHits: number[]
  rootYuneng: boolean
  generations: ChainGeneration[]
}

export interface SubResult {
  uid: string
  hits: number[]
  yuneng: boolean
}

export interface RoundResult {
  uid: string
  codeSet: ElementCodeSet
  mainHits: number[]
  mainYuneng: boolean
  sub: SubResult[]
  chain: ChainResult
  e: number
  events: ElementHitEvent[]
  initialResonant: boolean
  initialYuneng: boolean
  initialMask: boolean[]
  round: number
}

export interface CheatRoundSummary {
  round: number
  uid: string
  resonantUids: number
  yunengUids: number
  e: number
  eCounts: number[]
}

export interface CheatResult {
  regime: 1 | 2
  firstRound: RoundResult
  rounds: CheatRoundSummary[]
  totalUids: number
  resonantUids: number
  yunengUids: number
  eCounts: number[]
  events: ElementHitEvent[]
  factor: number
  initialMask: boolean[]
}

export interface PurityInfo {
  l: number
  label: string
  text: string
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

/** FNV-1a 32 位；只用于稳定的种子，不用于安全目的。 */
export function hashString(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function makeRng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function digit(rng: () => number) {
  return Math.floor(rng() * 10)
}

function randomDigits(length: number, rng: () => number) {
  let out = ''
  for (let i = 0; i < length; i++) out += digit(rng)
  return out
}

export function uidFromSeed(seed: string | number): string {
  const seedNumber = typeof seed === 'number' ? seed : hashString(seed)
  return randomDigits(UID_LENGTH, makeRng(seedNumber))
}

/**
 * 原始 1014 点采样 → 1014 位 UID。
 * y 不参与平滑；调用方必须传入原始采样。
 *
 * 为了让局部抖动也能产生数据起伏：先按本次折线的纵向跨度自动增益，
 * 再让 y 轴在 0–9 上循环 UID_Y_CYCLES 次。极端平直的轨迹没有可放大的
 * 信息，退回原始量化。
 */
export function uidFromSamples(samples: number[]): string {
  if (samples.length !== UID_LENGTH) {
    throw new Error(`需要 ${UID_LENGTH} 个原始采样点，实际为 ${samples.length}`)
  }
  const clamped = samples.map((v) => clamp(v, 0, 1))
  let min = 1
  let max = 0
  for (const v of clamped) {
    if (v < min) min = v
    if (v > max) max = v
  }
  const range = max - min
  const gainable = range >= UID_Y_MIN_RANGE
  return clamped
    .map((v) => {
      if (!gainable) {
        return String(clamp(Math.round(v * 9), 0, 9))
      }
      const normalized = (v - min) / range
      const cycle = ((normalized * UID_Y_CYCLES) % 1 + 1) % 1
      return String(clamp(Math.floor(cycle * 10), 0, 9))
    })
    .join('')
}

export function standardCodeLength(z: number) {
  if (z <= 20) return 14
  if (z >= 109) return 16
  return 15
}

export function cheatCodeLength(z: number) {
  if (z <= 20) return 6
  if (z >= 109) return 8
  return 7
}

export function codeSetFromUid(uid: string): ElementCodeSet {
  const rng = makeRng(hashString(`element-codes|${uid}`))
  const used = new Set<string>()
  const byZ: Record<number, string> = {}
  for (const el of ELEMENTS) {
    let code = ''
    do {
      code = randomDigits(standardCodeLength(el.z), rng)
    } while (used.has(code))
    used.add(code)
    byZ[el.z] = code
  }
  return { byZ, yunengCode: YUNENG_CODE }
}

export function matchElements(uid: string, codes: ElementCodeSet, cheat: boolean): number[] {
  const hits: number[] = []
  for (const el of ELEMENTS) {
    const code = codes.byZ[el.z]
    if (!code) continue
    const length = cheat ? cheatCodeLength(el.z) : code.length
    if (uid.includes(code.slice(0, length))) hits.push(el.z)
  }
  return hits
}

export function matchYuneng(uid: string, code = YUNENG_CODE): boolean {
  return uid.includes(code.slice(0, YUNENG_MATCH_LENGTH))
}

function makeChildUid(parentUid: string, level: number, index: number, regime: 0 | 1 | 2): string {
  const seed = hashString(`${parentUid}|e|${level}|${index}|${regime}`)
  return uidFromSeed(seed)
}

function makeSubUid(mainUid: string, index: number, regime: 0 | 1 | 2): string {
  const seed = hashString(`${mainUid}|sub|${index}|${regime}`)
  return uidFromSeed(seed)
}

export function runChain(
  rootUid: string,
  codes: ElementCodeSet,
  cheat: boolean,
  factor: number,
  regime: 0 | 1 | 2,
  rootHits?: number[],
  rootYuneng?: boolean
): ChainResult {
  const mainHits = rootHits ?? matchElements(rootUid, codes, cheat)
  const mainYuneng = rootYuneng ?? matchYuneng(rootUid, codes.yunengCode)
  if (mainHits.length === 0) {
    return { e: 0, rootHits: mainHits, rootYuneng: mainYuneng, generations: [] }
  }

  let level = 1
  let parentUid = rootUid
  let e = 1
  const generations: ChainGeneration[] = []

  while (level < MAX_E) {
    const children: ChainChild[] = []
    for (let i = 0; i < factor; i++) {
      const uid = makeChildUid(parentUid, level, i, regime)
      const hits = matchElements(uid, codes, cheat)
      const yuneng = matchYuneng(uid, codes.yunengCode)
      children.push({ uid, hits, yuneng, chosen: false })
    }
    const firstHitIndex = children.findIndex((c) => c.hits.length > 0)
    if (firstHitIndex < 0) {
      generations.push({ level: level + 1, parentUid, children, firstHitIndex: -1 })
      break
    }
    children[firstHitIndex].chosen = true
    generations.push({ level: level + 1, parentUid, children, firstHitIndex })
    parentUid = children[firstHitIndex].uid
    level += 1
    e = level
  }

  return { e, rootHits: mainHits, rootYuneng: mainYuneng, generations }
}

function eventsFromChain(
  chain: ChainResult,
  rootUid: string,
  round: number
): ElementHitEvent[] {
  const events: ElementHitEvent[] = []
  for (const z of chain.rootHits) {
    events.push({ z, source: 'main', e: 1, round, uid: rootUid })
  }
  for (const generation of chain.generations) {
    for (const child of generation.children) {
      for (const z of child.hits) {
        events.push({ z, source: 'child', e: generation.level, round, uid: child.uid })
      }
    }
  }
  return events
}

function makeRound(
  mainUid: string,
  options: {
    round: number
    regime: 0 | 1 | 2
    cheat: boolean
    factor: number
  }
): RoundResult {
  const { round, regime, cheat, factor } = options
  const codeSet = codeSetFromUid(mainUid)
  const mainHits = matchElements(mainUid, codeSet, cheat)
  const mainYuneng = matchYuneng(mainUid, codeSet.yunengCode)
  const chain = runChain(mainUid, codeSet, cheat, factor, regime, mainHits, mainYuneng)
  const sub: SubResult[] = []
  for (let i = 0; i < factor; i++) {
    const uid = makeSubUid(mainUid, i, regime)
    sub.push({
      uid,
      hits: matchElements(uid, codeSet, cheat),
      yuneng: matchYuneng(uid, codeSet.yunengCode),
    })
  }

  const events = eventsFromChain(chain, mainUid, round)
  for (const s of sub) {
    for (const z of s.hits) events.push({ z, source: 'sub', e: 1, round, uid: s.uid })
  }
  const initialMask = [mainHits.length > 0, ...sub.map((s) => s.hits.length > 0)]
  const e = Math.max(chain.e, initialMask.some(Boolean) ? 1 : 0)

  return {
    uid: mainUid,
    codeSet,
    mainHits,
    mainYuneng,
    sub,
    chain,
    e,
    events,
    initialResonant: initialMask.some(Boolean),
    initialYuneng: mainYuneng || sub.some((s) => s.yuneng),
    initialMask,
    round,
  }
}

export function runNormal(rawUid: string): RoundResult {
  return makeRound(rawUid, { round: 1, regime: 0, cheat: false, factor: 9 })
}

export function runCheat(rawUid: string, regime: 1 | 2): CheatResult {
  const factor = regime === 2 ? 99 : 9
  const rounds: CheatRoundSummary[] = []
  const eCounts = new Array<number>(MAX_E + 1).fill(0)
  const events: ElementHitEvent[] = []
  const initialMask: boolean[] = []
  let firstRound: RoundResult | null = null
  let resonantUids = 0
  let yunengUids = 0
  const rawHash = hashString(rawUid)

  for (let round = 1; round <= 100; round++) {
    const mainUid =
      round === 1 ? rawUid : uidFromSeed(hashString(`${rawHash}|cheat-round|${round}|${regime}`))
    const result = makeRound(mainUid, { round, regime, cheat: true, factor })
    if (!firstRound) firstRound = result

    const roundResonant =
      (result.mainHits.length > 0 ? 1 : 0) +
      result.sub.reduce((sum, s) => sum + (s.hits.length > 0 ? 1 : 0), 0)
    const roundYuneng =
      (result.mainYuneng ? 1 : 0) + result.sub.reduce((sum, s) => sum + (s.yuneng ? 1 : 0), 0)
    resonantUids += roundResonant
    yunengUids += roundYuneng

    // E 级统计按“命中 UID”计：每个初始命中至少 E1，子代命中按层级递增。
    const roundECounts = new Array<number>(MAX_E + 1).fill(0)
    roundECounts[1] = result.initialMask.filter(Boolean).length
    for (const generation of result.chain.generations) {
      if (generation.level < 2 || generation.level > MAX_E) continue
      roundECounts[generation.level] += generation.children.filter((child) => child.hits.length > 0).length
    }
    for (let e = 1; e <= MAX_E; e++) eCounts[e] += roundECounts[e]

    events.push(...result.events)
    initialMask.push(...result.initialMask)
    rounds.push({
      round,
      uid: mainUid,
      resonantUids: roundResonant,
      yunengUids: roundYuneng,
      e: result.e,
      eCounts: roundECounts,
    })
  }

  return {
    regime,
    firstRound: firstRound!,
    rounds,
    totalUids: 100 * (factor + 1),
    resonantUids,
    yunengUids,
    eCounts,
    events,
    factor,
    initialMask,
  }
}

export function uidSummary(uid: string) {
  return `${uid.slice(0, 8)}…${uid.slice(-8)}`
}

export function elementName(z: number) {
  return ELEMENTS.find((el) => el.z === z)?.name ?? `#${z}`
}

export function elementNames(zs: number[]) {
  return zs.map((z) => elementName(z)).join('、')
}

export function shortestPeriod(uid: string): number {
  const n = uid.length
  for (let l = 1; l <= Math.floor(n / 2); l++) {
    let ok = true
    for (let i = l; i < n; i++) {
      if (uid[i] !== uid[i % l]) {
        ok = false
        break
      }
    }
    if (ok) return l
  }
  return n
}

export function purityInfo(uid: string): PurityInfo {
  const l = shortestPeriod(uid)
  if (l === 1) return { l, label: '极限单频', text: 'L=1，单环系基态' }
  if (l === 2) return { l, label: '极高纯度', text: 'L=2，接近理论上限' }
  if (l <= 4) return { l, label: '高纯度', text: `L=${l}，周期稳定` }
  if (l <= 12) return { l, label: '中低纯度', text: `L=${l}，伴随频谱噪声` }
  if (l > 20) return { l, label: '混沌态', text: l >= uid.length ? '无重复单元' : `L=${l}，超出匹配窗口` }
  return { l, label: '低纯度', text: `L=${l}，重复单元过长` }
}

export function reportForRound(result: RoundResult) {
  const l = purityInfo(result.uid)
  const mainHits = result.mainHits
  const subHits = [...new Set(result.sub.flatMap((s) => s.hits))]
  const yuneng =
    result.mainYuneng ||
    result.sub.some((s) => s.yuneng) ||
    result.chain.rootYuneng ||
    result.chain.generations.some((gen) => gen.children.some((child) => child.yuneng))
  const allElementHits = new Set<number>([...mainHits, ...subHits])
  const civilian = allElementHits.size === 0 && !yuneng
  const classes: string[] = []
  if (mainHits.length > 1) classes.push('多谱法师')
  else if (mainHits.length === 1) classes.push('元素法师')
  if (subHits.length > 0) classes.push('失谐频段')
  if (yuneng) classes.push('驭能法师')
  if (!classes.length) classes.push('平民')

  return {
    uid: uidSummary(result.uid),
    l,
    classes,
    mainHits,
    subHits,
    yuneng,
    e: result.e,
    civilian,
    lines: [
      `UID：${uidSummary(result.uid)}`,
      `L 值：${l.l}（${l.label}；${l.text}）`,
      `主 CMC：${mainHits.length ? elementNames(mainHits) : '无标准元素匹配'}`,
      `副 CMC（失谐偏移）：${subHits.length ? `${elementNames(subHits)}${result.sub.some((s) => s.yuneng) ? ' · 驭能' : ''}` : '无'}`,
      `判定：${classes.join(' / ')}`,
      `E 等级：${result.e > 0 ? `E${result.e}` : 'E0'}`,
    ],
  }
}

export function cheatReport(result: CheatResult) {
  const frequency = result.totalUids > 0 ? (result.resonantUids / result.totalUids) * 100 : 0
  const eParts = result.eCounts
    .map((count, e) => (e >= 1 && count > 0 ? `E${e}:${count}` : null))
    .filter(Boolean)
  return {
    total: result.totalUids,
    resonant: result.resonantUids,
    frequency,
    yuneng: result.yunengUids,
    eCounts: result.eCounts,
    eParts,
  }
}
