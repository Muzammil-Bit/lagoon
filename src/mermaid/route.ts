import type { LayoutEdge, LayoutModelEdge, Point, RoutePoint, Side } from '@mermaid-js/core/layout'

export interface Box {
  /** Centre. */
  x: number
  y: number
  width: number
  height: number
}

const OUT = 28
const CORNER = 12
const horizontal = (side: Side) => side === 'left' || side === 'right'
const opposite: Record<Side, Side> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }

function sidesFor(edge: LayoutEdge, a: Box, b: Box, flowsSideways: boolean): [Side, Side] {
  const gapX = Math.abs(b.x - a.x) - (a.width + b.width) / 2
  const gapY = Math.abs(b.y - a.y) - (a.height + b.height) / 2
  const across = flowsSideways ? gapX >= 24 || gapX >= gapY : gapY < 24 && gapX > gapY
  const from: Side = across ? (b.x >= a.x ? 'right' : 'left') : b.y >= a.y ? 'bottom' : 'top'
  const source = edge.sides?.source ?? from
  return [source, edge.sides?.target ?? opposite[from]]
}

function port(box: Box, side: Side, offset: number): Point {
  if (side === 'left') return { x: box.x - box.width / 2, y: box.y + offset }
  if (side === 'right') return { x: box.x + box.width / 2, y: box.y + offset }
  if (side === 'top') return { x: box.x + offset, y: box.y - box.height / 2 }
  return { x: box.x + offset, y: box.y + box.height / 2 }
}

const step = (p: Point, side: Side, by: number): Point => ({
  x: p.x + (side === 'right' ? by : side === 'left' ? -by : 0),
  y: p.y + (side === 'bottom' ? by : side === 'top' ? -by : 0),
})

/** Right-angled path between two ports, leaving and arriving square to each side. */
function path(a: Point, sideA: Side, b: Point, sideB: Side): Point[] {
  if (horizontal(sideA) !== horizontal(sideB)) return [a, horizontal(sideA) ? { x: b.x, y: a.y } : { x: a.x, y: b.y }, b]
  if (horizontal(sideA)) {
    if (Math.abs(a.y - b.y) < 1 && sideA !== sideB) return [a, b]
    const ends = [step(a, sideA, OUT).x, step(b, sideB, OUT).x]
    const x = sideA !== sideB ? (a.x + b.x) / 2 : sideA === 'right' ? Math.max(...ends) : Math.min(...ends)
    return [a, { x, y: a.y }, { x, y: b.y }, b]
  }
  if (Math.abs(a.x - b.x) < 1 && sideA !== sideB) return [a, b]
  const ends = [step(a, sideA, OUT).y, step(b, sideB, OUT).y]
  const y = sideA !== sideB ? (a.y + b.y) / 2 : sideA === 'bottom' ? Math.max(...ends) : Math.min(...ends)
  return [a, { x: a.x, y }, { x: b.x, y }, b]
}

function endLabel(p: Point, side: Side, size: { width: number; height: number }): Point {
  const out = step(p, side, horizontal(side) ? size.width / 2 + 16 : size.height / 2 + 16)
  return horizontal(side) ? { x: out.x, y: out.y - size.height / 2 - 5 } : { x: out.x + size.width / 2 + 7, y: out.y }
}

/**
 * Draws every line for shapes the user has arranged. `spread` gives each line its own point on a
 * side, which diagrams with symbols at the ends of their lines need.
 */
export function routeEdges(edges: readonly LayoutEdge[], boxes: Map<string, Box>, flowsSideways: boolean, spread: boolean, spans: Map<string, number>) {
  const routed = new Map<string, LayoutModelEdge>()
  const drawn = edges.filter((e) => boxes.has(e.source) && boxes.has(e.target))
  const sides = new Map(drawn.map((e) => [e.id, sidesFor(e, boxes.get(e.source)!, boxes.get(e.target)!, flowsSideways)]))

  const offsets = new Map<string, number>()
  const pairs = new Map<string, LayoutEdge[]>()
  for (const e of drawn) {
    const key = [e.source, e.target].sort().join('\0')
    pairs.set(key, [...(pairs.get(key) ?? []), e])
  }
  for (const pair of pairs.values())
    if (pair.length > 1)
      pair.forEach((e, i) => {
        const offset = (i - (pair.length - 1) / 2) * 16
        offsets.set(`${e.id}\0s`, offset).set(`${e.id}\0t`, offset)
      })

  if (spread) {
    const ends = new Map<string, { key: string; toward: number }[]>()
    for (const e of drawn) {
      if (e.source === e.target) continue
      const [from, to] = sides.get(e.id)!
      const add = (node: string, side: Side, end: string, other: string) => {
        const box = boxes.get(other)!
        const key = `${node}\0${side}`
        ends.set(key, [...(ends.get(key) ?? []), { key: `${e.id}\0${end}`, toward: horizontal(side) ? box.y : box.x }])
      }
      add(e.source, from, 's', e.target)
      add(e.target, to, 't', e.source)
    }
    for (const [key, list] of ends) {
      if (list.length < 2) continue
      const [node, side] = key.split('\0')
      const box = boxes.get(node)!
      const length = horizontal(side as Side) ? box.height : box.width
      // Slanted shapes say how much of a side lines can still reach.
      const room = Math.min(spans.get(node) ?? length, length - 24)
      const gap = Math.max(0, Math.min(28, room / (list.length - 1)))
      list.sort((a, b) => a.toward - b.toward || (a.key < b.key ? -1 : 1))
      list.forEach((end, i) => offsets.set(end.key, (i - (list.length - 1) / 2) * gap))
    }
  }

  for (const e of drawn) {
    const a = boxes.get(e.source)!
    const b = boxes.get(e.target)!
    let [from, to] = sides.get(e.id)!
    let points: Point[]
    let label: Point
    if (e.source === e.target) {
      from = to = 'right'
      const x = a.x + a.width / 2
      const reach = Math.min(12, a.height / 4)
      points = [
        { x, y: a.y - reach },
        { x: x + OUT, y: a.y - reach },
        { x: x + OUT, y: a.y + reach },
        { x, y: a.y + reach },
      ]
      label = { x: x + OUT + (e.label?.width ?? 0) / 2, y: a.y }
    } else {
      points = path(port(a, from, offsets.get(`${e.id}\0s`) ?? 0), from, port(b, to, offsets.get(`${e.id}\0t`) ?? 0), to)
      const length = (i: number) => Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y)
      let longest = 0
      for (let i = 1; i < points.length - 1; i++) if (length(i) > length(longest)) longest = i
      label = {
        x: (points[longest].x + points[longest + 1].x) / 2,
        y: (points[longest].y + points[longest + 1].y) / 2,
      }
    }
    routed.set(e.id, {
      points: points.map((p, i): RoutePoint => {
        const other = points[i + 1] ?? points[i - 1]
        return { ...p, axis: Math.abs(other.x - p.x) >= Math.abs(other.y - p.y) ? 'h' : 'v' }
      }),
      ...(e.label && { label }),
      ...(e.startLabel && { startLabel: endLabel(points[0], from, e.startLabel) }),
      ...(e.endLabel && { endLabel: endLabel(points.at(-1)!, to, e.endLabel) }),
      ports: { source: from, target: to },
      curve: 'rounded',
      radius: CORNER,
    })
  }
  return routed
}
