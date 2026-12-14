import { createContentLoader } from 'vitepress'

export interface GraphNode {
  id: string
  code: string
  title: string
  url: string
  group: string
  groupLabel: string
  cluster: string
  discipline: string
  missing: boolean
}

export interface GraphEdge {
  source: string
  target: string
  missing: boolean
}

export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
  /** 指向未入库档案的引用数量；这些引用不画成幽灵节点，避免把图撑散。 */
  missingRefs: number
}

declare const data: GraphData
export { data }

/**
 * 档案引用图数据：从 archive/*.md 的 refs 与 discipline/group 自动生成。
 * 默认按一级文件夹（ADM / BIO / COS / ENG / MAT / PHY）聚集，子文件夹信息保留在节点提示里。
 */
export default createContentLoader<GraphData>('archive/*.md', {
  transform(raw) {
    const pages = raw.filter((page) => page.frontmatter?.layout === 'archive')
    const nodes: GraphNode[] = []
    const byCode = new Map<string, GraphNode>()

    for (const page of pages) {
      const fm = page.frontmatter as Record<string, any>
      const code = String(fm.code ?? '')
      if (!code) continue
      const discipline = String(fm.discipline ?? '未归类')
      const group = String(fm.group ?? '')
      const node: GraphNode = {
        id: code,
        code,
        title: String(fm.title ?? code),
        url: page.url,
        group,
        groupLabel: group ? `${discipline} / ${group}` : discipline,
        cluster: discipline,
        discipline,
        missing: false,
      }
      nodes.push(node)
      byCode.set(code, node)
    }

    const edges: GraphEdge[] = []
    const seen = new Set<string>()
    let missingRefs = 0

    for (const page of pages) {
      const fm = page.frontmatter as Record<string, any>
      const source = String(fm.code ?? '')
      if (!source) continue
      const refs = Array.isArray(fm.refs) ? fm.refs : []
      for (const ref of refs) {
        const targetCode = String((ref as any).code ?? '')
        if (!targetCode || targetCode === source) continue

        const target = byCode.get(targetCode)
        if (!target) {
          missingRefs++
          continue
        }

        const key = `${source}→${targetCode}`
        if (seen.has(key)) continue
        seen.add(key)
        edges.push({ source, target: targetCode, missing: false })
      }
    }

    return { nodes, edges, missingRefs }
  },
})
