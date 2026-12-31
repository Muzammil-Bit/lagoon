import { describe, expect, it } from 'vitest'
import * as flow from './flow-edit'

const RICH = `---
title: Orders
---
%% keep: how orders move
flowchart LR
  a[Cart] & b(("Guest")) -->|adds| c{Ok?} -.-> d:::hot ; e
  subgraph one [Shop]
    direction TB
    %% inside
    x -- text --- y
    subgraph two
      z[(DB)]
    end
  end
  one ==> a
  a link1@--o b
  d@{ shape: cloud, label: "Sky, high" }
  c <--> x & y
  classDef hot fill:#fee
  style a fill:#f00,stroke-width:3px
  class a,b hot
  linkStyle 0,3,4 stroke:#00f
  click d "https://example.com"
`
const SPECIAL = ['Pay "now" (card)', 'a & b < c > d', '#35; [x] {y} | z', 'end', '1. First', 'Two\nlines', '`tick`', 'Größe', '100%', 'C:\\dir', '$$x$$', 'a, b: c']

const read = (code: string) => {
  const result = flow.readFlow(code)
  if (!result) throw new Error(`Does not parse:\n${code}`)
  return result
}
const comments = (code: string) => code.match(/%%.*/g)

describe('reading', () => {
  it('sees shapes, lines and groups', () => {
    const f = read(RICH)
    expect(f.nodes.map((n) => `${n.id}:${n.shape}`)).toEqual(['a:rect', 'b:circle', 'c:diam', 'd:cloud', 'e:rect', 'x:rect', 'y:rect', 'z:cyl'])
    expect(f.lines.map((l) => `${l.source}${l.start}-${l.style}-${l.end}${l.target}`)).toContain('copen-dotted-pointd')
    expect(f.groups.map((g) => g.title)).toEqual(expect.arrayContaining(['Shop', 'two']))
  })
  it('leaves other diagram types alone', () => expect(flow.readFlow('sequenceDiagram\n a->>b: hi')).toBeNull())
})

describe('changing text', () => {
  it.each(SPECIAL)('writes %j on shapes, lines and groups', (text) => {
    for (const id of ['a', 'b', 'd', 'e', 'z']) expect(read(flow.setNodeText(RICH, id, text)).nodes.find((n) => n.id === id)?.text).toBe(text)
    for (const { id } of read(RICH).lines) expect(read(flow.setLine(RICH, id, { text })).lines.find((l) => l.text === text)).toBeTruthy()
    for (const id of ['one', 'two']) expect(read(flow.setGroupTitle(RICH, id, text)).groups.find((g) => g.id === id)?.title).toBe(text)
    const added = flow.addNode(RICH, { shape: 'cloud', text })
    expect(read(added.code).nodes.find((n) => n.id === added.id)).toMatchObject({ text, shape: 'cloud' })
  })
  it('leaves shapes and groups blank', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'z']) {
      const blank = flow.setNodeText(RICH, id, '')
      expect(read(blank).nodes.find((n) => n.id === id)?.text).toBe('')
      expect(read(flow.setNodeText(blank, id, 'Back')).nodes.find((n) => n.id === id)?.text).toBe('Back')
      expect(read(flow.setNodeShape(blank, id, 'hex')).nodes.find((n) => n.id === id)).toMatchObject({ text: '', shape: 'hex' })
    }
    for (const id of ['one', 'two']) expect(read(flow.setGroupTitle(RICH, id, '')).groups.find((g) => g.id === id)?.title).toBe('')
  })
  it('changes nothing else', () => {
    expect(flow.setNodeText(RICH, 'c', 'Fine?')).toBe(RICH.replace('{Ok?}', '{Fine?}'))
    expect(flow.setNodeText(RICH, 'd', 'Rain')).toBe(RICH.replace('"Sky, high"', '"Rain"'))
  })
})

const shapes = ['rect', 'rounded', 'stadium', 'diam', 'cyl', 'circle', 'dbl-circ', 'hex', 'lean-r', 'lean-l', 'trap-b', 'trap-t', 'fr-rect', 'odd', 'cloud', 'doc', 'tri', 'fork']
it.each(shapes)('turns any shape into %s and keeps its text', (shape) => {
  const before = read(RICH)
  for (const { id, text } of before.nodes) {
    const after = read(flow.setNodeShape(RICH, id, shape))
    expect(after.nodes.find((n) => n.id === id)).toEqual({ id, text, shape })
    expect(after.lines).toEqual(before.lines)
  }
})

it('changes one line of several drawn by one arrow', () => {
  const [first, second] = read(RICH).lines
  const code = flow.setLine(RICH, second.id, { style: 'thick', end: 'cross', start: 'open' })
  const after = read(code)
  expect(after.lines.find((l) => l.source === 'b' && l.target === 'c')).toMatchObject({ style: 'thick', end: 'cross', text: 'adds' })
  expect(after.lines.find((l) => l.source === 'a' && l.target === 'c')).toMatchObject({ style: first.style, end: 'point', text: 'adds' })
  expect(after.lines).toHaveLength(read(RICH).lines.length)
})

it('writes every line style and head', () => {
  for (const style of ['normal', 'thick', 'dotted'] as const)
    for (const end of ['open', 'point', 'circle', 'cross'] as const)
      for (const start of end === 'open' ? (['open'] as const) : (['open', end] as const))
        expect(read(flow.setLine('flowchart LR\n a -->|x| b', 'L_a_b_0', { style, start, end })).lines[0]).toMatchObject({ style, start, end, text: 'x' })
})

describe('removing', () => {
  it('renumbers linkStyle and forgets styles', () => {
    const code = flow.remove(RICH, ['a'])
    // Lines 0 (a to c), 4 (one to a) and 5 (a to b) go, so line 3 becomes line 2.
    expect(code).toMatch(/linkStyle 2 stroke/)
    expect(code).not.toMatch(/style a /)
    expect(code).toMatch(/class b hot/)
  })
  it('keeps what was inside a removed group', () => {
    const f = read(flow.remove(RICH, ['one']))
    expect(f.nodes.map((n) => n.id)).toEqual(expect.arrayContaining(['x', 'y', 'z']))
    expect(f.nodes.map((n) => n.id)).not.toContain('one')
    expect(f.groups.map((g) => g.id)).toEqual(['two'])
  })
})

it('groups, colours and turns', () => {
  const made = flow.group(RICH, ['a', 'e'], 'New')
  expect(read(made.code).groups.find((g) => g.id === made.id)?.members.toSorted()).toEqual(['a', 'e'])
  const inside = flow.addNode(RICH, { shape: 'rect', text: 'In', group: 'two' })
  expect(read(inside.code).groups.find((g) => g.id === 'two')?.members).toContain(inside.id)
  const coloured = flow.setColours(RICH, 'a', { fill: '#fff', stroke: '#000', color: '#111' })
  expect(coloured).toContain('style a fill:#fff,stroke:#000,color:#111,stroke-width:3px')
  expect(flow.setColours(coloured, 'a', null)).toContain('style a stroke-width:3px')
  expect(flow.setDirection(RICH, 'TB')).toBe(RICH.replace('flowchart LR', 'flowchart TB'))
})

it('survives long runs of random edits', () => {
  let seed = 7
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const pick = <T,>(list: readonly T[]) => list[random(list.length)]
  for (let run = 0; run < 60; run++) {
    let code = RICH
    for (let step = 0; step < 12; step++) {
      const f = read(code)
      const before = code
      const ids = f.nodes.map((n) => n.id)
      const sorted = (x: flow.Flow) => x.lines.map((l) => `${l.source}>${l.target}:${l.text}:${l.style}:${l.end}`).toSorted()
      const kind = random(6)
      let check: (after: flow.Flow) => void = () => {}
      if (kind === 0 && ids.length > 2) {
        const gone = [pick(ids), pick(ids)]
        code = flow.remove(code, gone)
        check = (after) => {
          expect(after.nodes.map((n) => n.id).toSorted()).toEqual(ids.filter((i) => !gone.includes(i)).toSorted())
          expect(sorted(after)).toEqual(sorted({ ...f, lines: f.lines.filter((l) => !gone.includes(l.source) && !gone.includes(l.target)) }))
        }
      } else if (kind === 1 && f.lines.length) {
        const line = pick(f.lines)
        code = flow.remove(code, [line.id])
        check = (after) => {
          expect(after.nodes.map((n) => n.id).toSorted()).toEqual(ids.toSorted())
          expect(sorted(after)).toEqual(sorted({ ...f, lines: f.lines.filter((l) => l !== line) }))
        }
      } else if (kind === 2 && f.groups.length) {
        const frame = pick(f.groups)
        code = flow.remove(code, [frame.id])
        check = (after) => {
          expect(after.nodes.map((n) => n.id).toSorted()).toEqual(ids.toSorted())
          expect(after.groups.map((g) => g.id).toSorted()).toEqual(f.groups.filter((g) => g !== frame).map((g) => g.id).toSorted())
        }
      } else if (kind === 3 && ids.length) {
        const added = flow.addNode(code, { shape: pick(shapes), text: pick(SPECIAL), from: pick(ids), group: pick([null, ...f.groups.map((g) => g.id)]) })
        code = added.code
        check = (after) => expect(after.lines).toHaveLength(f.lines.length + 1)
      } else if (kind === 4 && f.lines.length) {
        code = flow.setLine(code, pick(f.lines).id, { text: pick(SPECIAL), style: pick(['normal', 'thick', 'dotted'] as const) })
        check = (after) => expect(after.lines).toHaveLength(f.lines.length)
      } else if (ids.length) {
        const id = pick(ids)
        code = flow.setNodeText(flow.setNodeShape(code, id, pick(shapes)), id, 'Changed')
        check = (after) => expect(after.nodes.find((n) => n.id === id)?.text).toBe('Changed')
      }
      const seen = flow.readFlow(code)
      if (!seen) throw new Error(`Edit ${kind} broke the code:\n${before}\n---\n${code}`)
      try {
        check(seen)
        expect(comments(code)?.[0]).toBe('%% keep: how orders move')
      } catch (error) {
        throw new Error(`Edit ${kind} was wrong:\n${before}\n---\n${code}\n${(error as Error).message}`)
      }
    }
  }
})
