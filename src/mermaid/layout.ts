import type { LayoutEngine, LayoutGraph, LayoutModel } from '@mermaid-js/core/layout'
import { routeEdges, type Box } from './route'

/** Where the user put each shape: centres, by layout id. */
export type Positions = Record<string, { x: number; y: number }>

export interface Drawn {
  graph: LayoutGraph
  model: LayoutModel
  /** Where the drawing's top left corner sits on the canvas. */
  origin: { x: number; y: number }
}

/** Mermaid calls a layout with no arguments of ours, so one draw passes its input and output here. */
const draw: { positions: Positions | null; spread: boolean; result: Drawn | null } = {
  positions: null,
  spread: false,
  result: null,
}

export function withPositions<T>(positions: Positions | null, spread: boolean, render: () => T): { value: T; drawn: Drawn | null } {
  Object.assign(draw, { positions, spread, result: null })
  try {
    return { value: render(), drawn: draw.result }
  } finally {
    Object.assign(draw, { positions: null, result: null })
  }
}

/** The first spot along `down` where a box covers nothing. */
export function freeSpot(boxes: Iterable<Box>, box: Box, down = true): { x: number; y: number } {
  const taken = [...boxes]
  let { x, y } = box
  const hits = () =>
    taken.some((b) => Math.abs(b.x - x) < (b.width + box.width) / 2 + 24 && Math.abs(b.y - y) < (b.height + box.height) / 2 + 24)
  while (hits()) {
    if (down) y += 20
    else x += 20
  }
  return { x, y }
}

function arrange(graph: LayoutGraph, positions: Positions): Drawn {
  const boxes = new Map<string, Box>()
  const sideways = graph.direction === 'LR' || graph.direction === 'RL'
  const sign = graph.direction === 'RL' || graph.direction === 'BT' ? -1 : 1
  for (const { id, width, height } of graph.nodes) if (positions[id]) boxes.set(id, { ...positions[id], width, height })
  // Shapes added in the code go beside what they connect to.
  for (const { id, width, height } of graph.nodes) {
    if (boxes.has(id)) continue
    const before = graph.edges.find((e) => e.target === id && boxes.has(e.source))
    const after = graph.edges.find((e) => e.source === id && boxes.has(e.target))
    const beside = boxes.get(before?.source ?? after?.target ?? '')
    const by = before ? sign : -sign
    const at = beside
      ? sideways
        ? { x: beside.x + by * ((beside.width + width) / 2 + 64), y: beside.y }
        : { x: beside.x, y: beside.y + by * ((beside.height + height) / 2 + 56) }
      : { x: Math.min(...[...boxes.values()].map((b) => b.x), Infinity), y: Math.max(...[...boxes.values()].map((b) => b.y + 100), -Infinity) }
    if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) Object.assign(at, { x: 0, y: 0 })
    boxes.set(id, { ...freeSpot(boxes.values(), { ...at, width, height }, sideways || !beside), width, height })
  }

  const groups: LayoutModel['groups'] = new Map()
  const groupBox = (id: string): Box => {
    const done = groups.get(id)
    if (done) return done
    const group = graph.groups.find((g) => g.id === id)!
    const inside = [
      ...graph.nodes.filter((n) => n.parent === id).map((n) => boxes.get(n.id)!),
      ...graph.groups.filter((g) => g.parent === id).map((g) => groupBox(g.id)),
    ]
    const title = group.title ?? { width: 0, height: 0 }
    if (!inside.length) {
      const all = [...boxes.values()]
      const y = all.length ? Math.max(...all.map((b) => b.y + b.height / 2)) + 80 + 100 * groups.size : 0
      inside.push({ x: all.length ? Math.min(...all.map((b) => b.x)) : 0, y, width: 80, height: 30 })
    }
    let left = Math.min(...inside.map((b) => b.x - b.width / 2)) - group.padding.left
    let right = Math.max(...inside.map((b) => b.x + b.width / 2)) + group.padding.right
    const missing = title.width + 24 - (right - left)
    if (missing > 0) {
      left -= missing / 2
      right += missing / 2
    }
    const top = Math.min(...inside.map((b) => b.y - b.height / 2)) - group.padding.top - title.height
    const bottom = Math.max(...inside.map((b) => b.y + b.height / 2)) + group.padding.bottom
    const box = {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      width: right - left,
      height: bottom - top,
      title: { x: (left + right) / 2, y: top + title.height / 2 + 8 },
    }
    groups.set(id, box)
    return box
  }
  for (const g of graph.groups) groupBox(g.id)

  const spans = new Map(graph.nodes.flatMap((n) => (n.span === undefined ? [] : [[n.id, n.span] as const])))
  const edges = routeEdges(graph.edges, new Map([...groups, ...boxes]), sideways, draw.spread, spans)

  const pad = graph.diagramPadding ?? 8
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  const cover = (x: number, y: number, w = 0, h = 0) => {
    left = Math.min(left, x - w / 2)
    right = Math.max(right, x + w / 2)
    top = Math.min(top, y - h / 2)
    bottom = Math.max(bottom, y + h / 2)
  }
  for (const b of [...boxes.values(), ...groups.values()]) cover(b.x, b.y, b.width, b.height)
  for (const e of graph.edges) {
    const route = edges.get(e.id)
    route?.points.forEach((p) => cover(p.x, p.y))
    if (route?.label && e.label) cover(route.label.x, route.label.y, e.label.width, e.label.height)
  }
  if (left === Infinity) cover(0, 0)
  const origin = { x: left - pad, y: top - pad }
  const shift = <P extends { x: number; y: number }>(p: P): P => ({ ...p, x: p.x - origin.x, y: p.y - origin.y })

  return {
    graph,
    origin,
    model: {
      width: right - left + 2 * pad,
      height: bottom - top + 2 * pad,
      direction: graph.direction,
      nodes: new Map([...boxes].map(([id, b]) => [id, shift(b)])),
      groups: new Map([...groups].map(([id, g]) => [id, { ...shift(g), title: shift(g.title) }])),
      edges: new Map(
        [...edges].map(([id, e]) => [
          id,
          {
            ...e,
            points: e.points.map(shift),
            ...(e.label && { label: shift(e.label) }),
            ...(e.startLabel && { startLabel: shift(e.startLabel) }),
            ...(e.endLabel && { endLabel: shift(e.endLabel) }),
          },
        ]),
      ),
    },
  }
}

/** Mermaid's own layout until the user moves something, then the user's. */
export function movable(engine: LayoutEngine): LayoutEngine {
  return (graph, context) => {
    draw.result = draw.positions ? arrange(graph, draw.positions) : { graph, model: engine(graph, context), origin: { x: 0, y: 0 } }
    return draw.result.model
  }
}
