import type { Box } from '../mermaid/route'

export interface Guide {
  axis: 'x' | 'y'
  at: number
  from: number
  to: number
}

const SNAP = 6

/** Pulls a dragged shape into line with the nearest other centre on each axis. */
export function align(box: Box, others: readonly Box[]) {
  const nearest = (axis: 'x' | 'y') => {
    let best: Box | null = null
    for (const other of others) {
      const distance = Math.abs(other[axis] - box[axis])
      if (distance <= SNAP && (!best || distance < Math.abs(best[axis] - box[axis]))) best = other
    }
    return best
  }
  const column = nearest('x')
  const row = nearest('y')
  const x = column?.x ?? box.x
  const y = row?.y ?? box.y
  const guides: Guide[] = []
  if (column) guides.push({ axis: 'x', at: x, from: Math.min(y, column.y) - 50, to: Math.max(y, column.y) + 50 })
  if (row) guides.push({ axis: 'y', at: y, from: Math.min(x, row.x) - 80, to: Math.max(x, row.x) + 80 })
  return { x, y, guides }
}

/** The topmost, smallest box under a point. */
export function boxAt<B extends Box>(boxes: readonly B[], x: number, y: number, reach = 0): B | undefined {
  return boxes
    .filter((b) => Math.abs(b.x - x) <= b.width / 2 + reach && Math.abs(b.y - y) <= b.height / 2 + reach)
    .toSorted((a, b) => a.width * a.height - b.width * b.height)[0]
}
