<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withBase, useRouter } from 'vitepress'
import type { GraphData, GraphEdge, GraphNode } from '../data/graph.data'

const props = defineProps<{ data: GraphData }>()
const router = useRouter()

const NODE_W = 132
const NODE_H = 34
const CLUSTER_GAP_X = 80
const CLUSTER_GAP_Y = 84
const PAD = 42
const PER_RING = 6
const CENTER_CLEAR = 34

const DISC_ORDER = ['ADM', 'BIO', 'COS', 'ENG', 'INF', 'MAT', 'MIL', 'PHY']
const DISC_COLOR: Record<string, string> = {
  ADM: '#c59a6b',
  BIO: '#7fb08a',
  COS: '#8ea5e2',
  ENG: '#b3a183',
  INF: '#9b8fc9',
  MAT: '#d08f72',
  MIL: '#b57b7b',
  PHY: '#72b4c9',
}
const MISSING_COLOR = '#8f98a6'

type LayoutNode = GraphNode & { x: number; y: number; clusterKey: string; color: string }

interface DustParticle {
  x: number
  y: number
  r: number
  a: number
}

interface Cluster {
  key: string
  label: string
  discipline: string
  color: string
  nodes: LayoutNode[]
  particles: DustParticle[]
  x: number
  y: number
  w: number
  h: number
}

interface Layout {
  clusters: Cluster[]
  nodes: LayoutNode[]
  width: number
  height: number
}

interface EdgeView extends GraphEdge {
  key: string
  d: string
  sourceTitle: string
  targetTitle: string
}

function nodeColor(node: GraphNode) {
  return node.missing ? MISSING_COLOR : (DISC_COLOR[node.discipline] ?? '#7fa7c7')
}

function hashText(text: string) {
  let h = 2166136261
  for (const ch of String(text)) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619)
  return h >>> 0
}

function makeRandom(seed: number) {
  let x = seed >>> 0
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x / 4294967296
  }
}

/**
 * 同一文件夹的卡片按圆环分层排布，圆心留给文件夹名。
 * 每层最多 PER_RING 张；多出来的卡片进入外圈，并相对内圈错开半个间隔。
 * 每个环的半径从最小可行值向上试，直到环内、环间和圆心标签都不相交。
 */
function cardsOverlap(ax: number, ay: number, bx: number, by: number) {
  return Math.abs(ax - bx) < NODE_W + 8 && Math.abs(ay - by) < NODE_H + 8
}

function centerBlocked(x: number, y: number) {
  return Math.abs(x) < NODE_W / 2 + CENTER_CLEAR && Math.abs(y) < NODE_H / 2 + CENTER_CLEAR
}

function positionsOnRing(count: number, radius: number, offset: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / count + offset
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  })
}

function findRing(
  count: number,
  offset: number,
  existing: Array<{ x: number; y: number }>,
  start: number
) {
  let radius = start
  while (radius < 2200) {
    const positions = positionsOnRing(count, radius, offset)
    let ok = true
    for (let i = 0; i < positions.length && ok; i++) {
      const p = positions[i]
      if (centerBlocked(p.x, p.y)) {
        ok = false
        break
      }
      for (const e of existing) {
        if (cardsOverlap(p.x, p.y, e.x, e.y)) {
          ok = false
          break
        }
      }
      if (!ok) break
      for (let j = 0; j < i; j++) {
        if (cardsOverlap(p.x, p.y, positions[j].x, positions[j].y)) {
          ok = false
          break
        }
      }
    }
    if (ok) return { radius, positions }
    radius += 4
  }
  return { radius: 2200, positions: positionsOnRing(count, 2200, offset) }
}

function layoutRings(count: number) {
  const rings: number[] = []
  for (let left = count; left > 0; left -= PER_RING) {
    rings.push(Math.min(PER_RING, left))
  }

  const positions: Array<{ x: number; y: number }> = []
  let existing: Array<{ x: number; y: number }> = []
  let previous = 0
  let maxRadius = 0

  rings.forEach((ringCount, index) => {
    const offset = index % 2 === 1 ? Math.PI / ringCount : 0
    const start = index === 0 ? 90 : previous + 40
    const found = findRing(ringCount, offset, existing, start)
    positions.push(...found.positions)
    existing = existing.concat(found.positions)
    previous = found.radius
    maxRadius = Math.max(maxRadius, found.radius)
  })

  return {
    positions,
    w: maxRadius * 2 + NODE_W,
    h: maxRadius * 2 + NODE_H,
  }
}

function makeParticles(
  cx: number,
  cy: number,
  w: number,
  h: number,
  key: string,
  nodeCount: number
): DustParticle[] {
  const rand = makeRandom(hashText(`${key}|dust`))
  const total = 220 + nodeCount * 18
  const rx = w / 2 + 50
  const ry = h / 2 + 40
  return Array.from({ length: total }, () => {
    const angle = rand() * Math.PI * 2
    const rho = Math.pow(rand(), 0.68) * (0.9 + rand() * 0.22)
    return {
      x: cx + Math.cos(angle) * rx * rho,
      y: cy + Math.sin(angle) * ry * rho,
      r: 0.8 + Math.pow(rand(), 1.5) * 2.6,
      a: 0.05 + Math.pow(1 - Math.min(rho, 1), 1.1) * 0.36,
    }
  })
}

function buildLayout(data: GraphData, columnCount: number): Layout {
  const groupMap = new Map<string, { label: string; discipline: string; nodes: GraphNode[] }>()
  for (const node of data.nodes) {
    const key = node.missing ? 'MISSING' : node.cluster
    let group = groupMap.get(key)
    if (!group) {
      group = {
        label: node.missing ? '缺失引用' : node.cluster,
        discipline: node.discipline,
        nodes: [],
      }
      groupMap.set(key, group)
    }
    group.nodes.push(node)
  }

  const groups = [...groupMap.entries()]
    .map(([key, group]) => ({ key, ...group }))
    .sort((a, b) => {
      if (a.key === 'MISSING') return 1
      if (b.key === 'MISSING') return -1
      const ao = DISC_ORDER.indexOf(a.discipline)
      const bo = DISC_ORDER.indexOf(b.discipline)
      const an = ao < 0 ? 99 : ao
      const bn = bo < 0 ? 99 : bo
      return an - bn || a.label.localeCompare(b.label, 'zh-Hans-CN')
    })

  let maxW = 0
  let maxH = 0
  const sized = groups.map((group) => {
    const n = group.nodes.length
    const ringLayout = layoutRings(n)
    maxW = Math.max(maxW, ringLayout.w)
    maxH = Math.max(maxH, ringLayout.h)
    return { ...group, ringLayout, w: ringLayout.w, h: ringLayout.h }
  })

  const cellW = maxW + CLUSTER_GAP_X
  const cellH = maxH + CLUSTER_GAP_Y
  const rowCount = Math.ceil(sized.length / columnCount)
  const width = columnCount * cellW + PAD * 2
  const height = rowCount * cellH + PAD * 2

  const clusters: Cluster[] = []
  const layoutNodes: LayoutNode[] = []

  sized.forEach((group, index) => {
    const col = index % columnCount
    const row = Math.floor(index / columnCount)
    const cx = PAD + col * cellW + cellW / 2
    const cy = PAD + row * cellH + cellH / 2
    const color = group.nodes.length ? nodeColor(group.nodes[0]) : MISSING_COLOR
    const count = group.nodes.length
    const nodes: LayoutNode[] = group.nodes.map((node, i) => {
      const position = group.ringLayout.positions[i]
      return {
        ...node,
        x: cx + position.x,
        y: cy + position.y,
        clusterKey: group.key,
        color: nodeColor(node),
      }
    })
    layoutNodes.push(...nodes)
    clusters.push({
      key: group.key,
      label: group.label,
      discipline: group.discipline,
      color,
      nodes,
      particles: makeParticles(cx, cy, group.w, group.h, group.key, count),
      x: cx,
      y: cy,
      w: group.w,
      h: group.h,
    })
  })

  return { clusters, nodes: layoutNodes, width, height }
}

const columns = ref(3)
const layout = computed(() => buildLayout(props.data, columns.value))
const view = ref({ x: 0, y: 0, w: layout.value.width, h: layout.value.height })
const svg = ref<SVGSVGElement | null>(null)
const hoverId = ref<string | null>(null)
const narrow = ref(false)

watch(layout, () => {
  view.value = { x: 0, y: 0, w: layout.value.width, h: layout.value.height }
})

function fitView() {
  view.value = { x: 0, y: 0, w: layout.value.width, h: layout.value.height }
}

function zoomBy(factor: number) {
  const cur = view.value
  const nw = cur.w * factor
  const nh = cur.h * factor
  if (nw < layout.value.width * 0.25 || nw > layout.value.width * 2.6) return
  const cx = cur.x + cur.w / 2
  const cy = cur.y + cur.h / 2
  view.value = { x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh }
}

function onWheel(e: WheelEvent) {
  const el = svg.value
  if (!el) return
  const pt = el.createSVGPoint()
  pt.x = e.clientX
  pt.y = e.clientY
  const ctm = el.getScreenCTM()
  if (!ctm) return
  const loc = pt.matrixTransform(ctm.inverse())
  const cur = view.value
  const factor = e.deltaY > 0 ? 1.12 : 1 / 1.12
  const nw = cur.w * factor
  const nh = cur.h * factor
  if (nw < layout.value.width * 0.25 || nw > layout.value.width * 2.6) return
  view.value = {
    x: loc.x - (loc.x - cur.x) * factor,
    y: loc.y - (loc.y - cur.y) * factor,
    w: nw,
    h: nh,
  }
}

let dragStart: { x: number; y: number; view: { x: number; y: number; w: number; h: number } } | null = null
let suppressClick = false

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 || !svg.value) return
  dragStart = { x: e.clientX, y: e.clientY, view: { ...view.value } }
  suppressClick = false
  svg.value.setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!dragStart || !svg.value) return
  const rect = svg.value.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const dx = (e.clientX - dragStart.x) * (dragStart.view.w / rect.width)
  const dy = (e.clientY - dragStart.y) * (dragStart.view.h / rect.height)
  if (Math.abs(e.clientX - dragStart.x) + Math.abs(e.clientY - dragStart.y) > 3) {
    suppressClick = true
  }
  view.value = { ...dragStart.view, x: dragStart.view.x - dx, y: dragStart.view.y - dy }
}

function onPointerUp() {
  dragStart = null
  setTimeout(() => {
    suppressClick = false
  }, 60)
}

function shortTitle(title: string) {
  const text = String(title)
  return text.length > 9 ? `${text.slice(0, 9)}…` : text
}

function openNode(node: LayoutNode) {
  if (suppressClick || node.missing || !node.url) return
  const url = withBase(node.url)
  router.go(url).catch(() => {
    window.location.href = url
  })
}

const hovered = computed(() => layout.value.nodes.find((node) => node.id === hoverId.value) ?? null)
const neighborIds = computed(() => {
  const id = hoverId.value
  const set = new Set<string>()
  if (!id) return set
  for (const edge of props.data.edges) {
    if (edge.source === id) set.add(edge.target)
    if (edge.target === id) set.add(edge.source)
  }
  return set
})

function nodeClass(node: LayoutNode) {
  if (!hoverId.value) return {}
  if (node.id === hoverId.value) return { 'is-hover': true }
  if (neighborIds.value.has(node.id)) return { 'is-near': true }
  return { 'is-dim': true }
}

function edgeActive(edge: GraphEdge) {
  const id = hoverId.value
  return !!id && (edge.source === id || edge.target === id)
}

function edgeClass(edge: GraphEdge) {
  if (!hoverId.value) return {}
  return { 'is-active': edgeActive(edge), 'is-dim': !edgeActive(edge) }
}

function clipPoint(node: LayoutNode, tx: number, ty: number) {
  const dx = tx - node.x
  const dy = ty - node.y
  const hw = NODE_W / 2 + 3
  const hh = NODE_H / 2 + 3
  const scale = Math.min(hw / Math.max(Math.abs(dx), 0.0001), hh / Math.max(Math.abs(dy), 0.0001))
  return { x: node.x + dx * scale, y: node.y + dy * scale }
}

const nodeMap = computed(() => new Map(layout.value.nodes.map((node) => [node.id, node])))
const edgeViews = computed<EdgeView[]>(() => {
  const map = nodeMap.value
  const out: EdgeView[] = []
  props.data.edges.forEach((edge, index) => {
    const source = map.get(edge.source)
    const target = map.get(edge.target)
    if (!source || !target) return
    const p1 = clipPoint(source, target.x, target.y)
    const p2 = clipPoint(target, source.x, source.y)
    const dx = p2.x - p1.x
    const dy = p2.y - p1.y
    const dist = Math.hypot(dx, dy)
    if (dist < 1) return
    const sign = index % 2 === 0 ? 1 : -1
    const bend = Math.min(62, 10 + dist * 0.055) * sign
    const mx = (p1.x + p2.x) / 2 - (dy / dist) * bend
    const my = (p1.y + p2.y) / 2 + (dx / dist) * bend
    out.push({
      ...edge,
      key: `${edge.source}→${edge.target}-${index}`,
      d: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
      sourceTitle: source.title,
      targetTitle: target.title,
    })
  })
  return out
})

function chooseColumns() {
  const w = window.innerWidth
  narrow.value = w < 720
  columns.value = w < 720 ? 2 : 3
}

function onResize() {
  chooseColumns()
}

onMounted(() => {
  chooseColumns()
  window.addEventListener('resize', onResize)
  nextTick(fitView)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
})
</script>

<template>
  <div class="refgraph">
    <svg
      ref="svg"
      :viewBox="`${view.x} ${view.y} ${view.w} ${view.h}`"
      :preserveAspectRatio="narrow ? 'xMidYMin meet' : 'xMidYMid meet'"
      @wheel.prevent="onWheel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <defs>
        <marker
          id="ref-arrow"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 Z" fill="#7fa7c7" />
        </marker>
        <marker
          id="ref-arrow-missing"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 Z" fill="#8f98a6" />
        </marker>
        <radialGradient
          v-for="(cluster, index) in layout.clusters"
          :id="`cluster-glow-${index}`"
          :key="`glow-${cluster.key}`"
        >
          <stop offset="0%" :stop-color="cluster.color" stop-opacity="0.14" />
          <stop offset="52%" :stop-color="cluster.color" stop-opacity="0.07" />
          <stop offset="80%" :stop-color="cluster.color" stop-opacity="0.025" />
          <stop offset="100%" :stop-color="cluster.color" stop-opacity="0" />
        </radialGradient>
      </defs>

      <g
        v-for="(cluster, index) in layout.clusters"
        :key="`bg-${cluster.key}`"
        class="refgraph__cluster"
        aria-hidden="true"
      >
        <ellipse
          :cx="cluster.x"
          :cy="cluster.y"
          :rx="cluster.w / 2 + 32"
          :ry="cluster.h / 2 + 26"
          :fill="`url(#cluster-glow-${index})`"
        />
        <circle
          v-for="(particle, i) in cluster.particles"
          :key="i"
          :cx="particle.x"
          :cy="particle.y"
          :r="particle.r"
          :fill="cluster.color"
          :opacity="particle.a"
        />
      </g>

      <g class="refgraph__edges">
        <path
          v-for="edge in edgeViews"
          :key="edge.key"
          class="refgraph__edge"
          :class="[edgeClass(edge), { 'is-missing': edge.missing }]"
          :d="edge.d"
          :marker-end="edge.missing ? 'url(#ref-arrow-missing)' : 'url(#ref-arrow)'"
        >
          <title>{{ edge.sourceTitle }} → {{ edge.targetTitle }}</title>
        </path>
      </g>

      <g class="refgraph__cluster-labels" aria-hidden="true">
        <g v-for="cluster in layout.clusters" :key="`label-${cluster.key}`">
          <text
            :x="cluster.x"
            :y="cluster.y - 2"
            text-anchor="middle"
            class="refgraph__cluster-label"
            :fill="cluster.color"
          >
            {{ cluster.label }}
          </text>
          <text
            :x="cluster.x"
            :y="cluster.y + 14"
            text-anchor="middle"
            class="refgraph__cluster-count"
          >
            {{ cluster.nodes.length }} 篇
          </text>
        </g>
      </g>

      <g class="refgraph__nodes">
        <g
          v-for="node in layout.nodes"
          :key="node.id"
          class="refgraph__node"
          :class="nodeClass(node)"
          :transform="`translate(${node.x} ${node.y})`"
          @mouseenter="hoverId = node.id"
          @mouseleave="hoverId = null"
          @click.stop="openNode(node)"
        >
          <title>{{ node.title }} · {{ node.code }} · {{ node.groupLabel }}</title>
          <rect
            :x="-NODE_W / 2"
            :y="-NODE_H / 2"
            :width="NODE_W"
            :height="NODE_H"
            rx="3"
            class="refgraph__node-bg"
            :stroke="node.color"
            :stroke-dasharray="node.missing ? '3 3' : undefined"
          />
          <rect :x="-NODE_W / 2" :y="-NODE_H / 2" width="3" :height="NODE_H" :fill="node.color" />
          <text :x="-NODE_W / 2 + 12" y="0" class="refgraph__node-label">
            {{ shortTitle(node.title) }}
          </text>
        </g>
      </g>
    </svg>

    <div class="refgraph__hover">
      <template v-if="hovered">
        <strong>{{ hovered.title }}</strong>
        <span>{{ hovered.groupLabel }}</span>
        <small>{{ hovered.code }}</small>
        <em v-if="hovered.missing">该档尚未入库</em>
        <em v-else>点击打开档案</em>
      </template>
      <template v-else>
        <span>拖动平移 · 滚轮缩放</span>
        <span>悬停看引用 · 点击打开档案</span>
      </template>
    </div>

    <div class="refgraph__controls" aria-label="图谱缩放">
      <button type="button" title="缩小" @click="zoomBy(0.8)">−</button>
      <button type="button" title="放大" @click="zoomBy(1.25)">＋</button>
      <button type="button" class="is-text" title="适应窗口" @click="fitView">重置</button>
    </div>
  </div>
</template>

<style scoped>
.refgraph {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background:
    radial-gradient(ellipse at 50% 35%, rgba(29, 47, 67, 0.55), transparent 62%),
    #05080d;
}

.refgraph svg {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
  user-select: none;
}

.refgraph svg:active {
  cursor: grabbing;
}

.refgraph__cluster {
  pointer-events: none;
}

.refgraph__cluster-label {
  font: 600 12px/1 var(--mono);
  letter-spacing: 0.16em;
  dominant-baseline: middle;
  paint-order: stroke;
  stroke: rgba(5, 8, 13, 0.85);
  stroke-width: 3px;
  stroke-linejoin: round;
  opacity: 0.95;
}

.refgraph__cluster-count {
  fill: rgba(255, 255, 255, 0.38);
  font: 8px/1 var(--mono);
  letter-spacing: 0.08em;
  dominant-baseline: middle;
  paint-order: stroke;
  stroke: rgba(5, 8, 13, 0.72);
  stroke-width: 2px;
}

.refgraph__edge {
  fill: none;
  stroke: #6f93b2;
  stroke-width: 1;
  opacity: 0.2;
  pointer-events: none;
  transition: opacity 0.18s ease, stroke 0.18s ease;
}

.refgraph__edge.is-missing {
  stroke: #8f98a6;
  stroke-dasharray: 4 4;
  opacity: 0.34;
}

.refgraph__edge.is-active {
  stroke: #e4c08a;
  opacity: 0.9;
}

.refgraph__edge.is-dim {
  opacity: 0.035;
}

.refgraph__node {
  cursor: pointer;
  transition: opacity 0.18s ease;
}

.refgraph__node-bg {
  fill: rgba(9, 15, 23, 0.94);
  stroke-width: 1;
  transition: fill 0.18s ease, stroke-width 0.18s ease;
}

.refgraph__node:hover .refgraph__node-bg {
  fill: rgba(19, 30, 43, 0.98);
  stroke-width: 1.7;
}

.refgraph__node.is-near .refgraph__node-bg {
  stroke-width: 1.6;
}

.refgraph__node.is-dim {
  opacity: 0.24;
}

.refgraph__node-label {
  fill: #e4ebf3;
  font: 500 11px/1 var(--serif);
  dominant-baseline: middle;
  pointer-events: none;
}

/* 图上浮层压在近黑画布上，不能用为纸面调的 --ink-*；
   这里按画布底色重算一组墨阶（与 GraphLayout 的 --g-ink-* 同级）。 */
.refgraph__hover {
  position: absolute;
  left: 18px;
  bottom: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: min(360px, calc(100% - 36px));
  padding: 10px 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(6, 11, 17, 0.82);
  pointer-events: none;
  font: 10px/1.5 var(--mono);
  letter-spacing: 0.03em;
  color: #aebccb;
}

.refgraph__hover strong {
  font: 500 13px/1.4 var(--serif);
  letter-spacing: 0.04em;
  color: #f2f6fb;
}

.refgraph__hover span {
  color: #aebccb;
}

.refgraph__hover small {
  font-size: 9px;
  color: #8c9bab;
  overflow-wrap: anywhere;
}

.refgraph__hover em {
  font-style: normal;
  font-size: 9px;
  color: #d8b581;
}

.refgraph__controls {
  position: absolute;
  right: 18px;
  bottom: 18px;
  display: flex;
  gap: 4px;
}

.refgraph__controls button {
  min-width: 30px;
  height: 30px;
  padding: 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(6, 11, 17, 0.86);
  color: #ccd7e3;
  font: 12px/1 var(--mono);
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease;
}

.refgraph__controls button:hover,
.refgraph__controls button:focus-visible {
  border-color: #7fa7c7;
  color: #fff;
  outline: none;
}

.refgraph__controls button.is-text {
  font-size: 9px;
  letter-spacing: 0.08em;
}

@media (max-width: 620px) {
  .refgraph__hover {
    left: 10px;
    bottom: 10px;
    max-width: calc(100% - 20px);
  }

  .refgraph__controls {
    right: 10px;
    bottom: 10px;
  }

  .refgraph__hover span:last-child {
    display: none;
  }
}
</style>
