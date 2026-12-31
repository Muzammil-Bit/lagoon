import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TEMPLATES } from '../mermaid/templates'
import * as library from './library'
import { useLagoon } from './store'

const get = () => useLagoon.getState()
const open = async (code: string) => {
  get().load({ id: 'test', name: 'Test', doc: { code, positions: null } })
  await drawn()
}
const drawn = () => vi.waitFor(() => expect(get().scene?.code).toBe(get().doc.code))
const node = (id: string) => get().scene!.nodes.find((n) => n.id === id)!
const list = () =>
  new Promise<library.SavedDiagram[]>((resolve) => {
    const stop = library.watchDiagrams((found) => {
      resolve(found)
      setTimeout(() => stop())
    })
  })

let stop = () => {}
beforeEach(() => {
  useLagoon.setState({ toast: null, scheme: 'light' })
})
afterEach(() => {
  stop()
  stop = () => {}
})

it('adds, connects, types and undoes', async () => {
  await open('flowchart LR\n  a[One] --> b[Two]\n')
  get().addNode('diam', { x: 50, y: 300 })
  expect(get().editing?.id).toBe('choice1')
  get().finishTyping('Good (enough)?')
  await drawn()
  expect(get().doc.code).toContain('choice1{"Good (enough)?"}')
  expect(node('choice1')).toMatchObject({ x: 50, y: 300 })
  expect(get().connect('b', 'choice1')).toBe(true)
  expect(get().connect('b', 'choice1')).toBe(false)
  get().undo()
  get().undo()
  get().undo()
  expect(get().doc).toEqual({ code: 'flowchart LR\n  a[One] --> b[Two]\n', positions: null })
  get().redo()
  await drawn()
  expect(get().flow?.nodes).toHaveLength(3)
})

it('drags as one step and tidies up again', async () => {
  await open('flowchart LR\n  a --> b\n')
  const [a, b] = [node('a'), node('b')]
  for (let i = 1; i <= 5; i++) get().drag([{ id: 'a', x: a.x, y: a.y + i * 30 }])
  get().endDrag()
  expect(node('a').y).toBeCloseTo(a.y + 150, 0)
  expect(node('b').x).toBeCloseTo(b.x, 0)
  expect(get().past).toHaveLength(1)
  get().tidy()
  expect(node('a').y).toBeCloseTo(a.y, 3)
  get().undo()
  expect(node('a').y).toBeCloseTo(a.y + 150, 0)
})

it('moves everything in a group with it', async () => {
  await open('flowchart LR\n  subgraph g\n    subgraph h\n      a\n    end\n    b\n  end\n  b --> c\n')
  const [a, b, c] = [node('a'), node('b'), node('c')]
  get().nudge(['g'], 0, 40)
  expect([node('a').y - a.y, node('b').y - b.y, node('c').y - c.y].map((d) => Math.round(d) + 0)).toEqual([40, 40, 0])
})

it('keeps the last drawing while the code has a mistake', async () => {
  await open('flowchart LR\n  a --> b\n')
  get().setCode('flowchart LR\n  a --> b[\n')
  await vi.waitFor(() => expect(get().error).toMatch(/Line 2/))
  expect(get().scene?.nodes).toHaveLength(2)
  get().addNode('rect', { x: 0, y: 0 })
  expect(get().doc.code).toBe('flowchart LR\n  a --> b[\n')
})

it('changes text in other types, and refuses text that breaks the diagram', async () => {
  await open('classDiagram\n  class Order\n  Order --> Item\n')
  get().nudge([get().scene!.nodes[0].id], 0, 100)
  const moved = get().scene!.nodes.map((n) => Math.round(n.y))
  const { locateText } = await import('../mermaid/text-edit')
  await get().replaceText(locateText(get().scene!, 'n:Order', 'Order'), 'Basket')
  await drawn()
  expect(get().doc.code).toBe('classDiagram\n  class Basket\n  Basket --> Item\n')
  expect(get().scene!.nodes.map((n) => Math.round(n.y))).toEqual(moved)
  await get().replaceText([{ start: 21, end: 27 }], '{{{')
  expect(get().doc.code).toContain('class Basket')
  expect(get().toast?.text).toContain('nothing was changed')
})

it('upgrades diagrams saved by the first version', async () => {
  const old = new Dexie('lagoon')
  old.version(1).stores({ diagrams: 'id, updatedAt' })
  await old.table('diagrams').put({
    id: 'mine',
    name: 'My flow',
    updatedAt: 5,
    doc: { code: 'flowchart LR\n  a --> b\n', issue: null, direction: 'LR', nodes: [{ id: 'a', text: 'a', shape: 'step', x: 10, y: 20 }, { id: 'b', text: 'b', shape: 'step', x: 300, y: 90 }], edges: [] },
  })
  old.close()

  stop = await library.startLibrary()
  expect(get()).toMatchObject({ id: 'mine', name: 'My flow', doc: { code: 'flowchart LR\n  a --> b\n', positions: { a: { x: 10, y: 20 }, b: { x: 300, y: 90 } } } })
  await drawn()
  expect(node('b')).toMatchObject({ x: 300, y: 90 })
})

it('keeps several diagrams apart', async () => {
  stop = await library.startLibrary()
  await library.createDiagram(TEMPLATES.find((t) => t.type === 'sequence')!)
  const sequence = get().id
  expect(get().past).toEqual([])
  get().setCode('sequenceDiagram\n  A->>B: Changed just before leaving\n')
  await library.openDiagram('mine')
  expect(get().doc.code).toContain('flowchart')
  await library.openDiagram(sequence)
  expect(get().doc.code).toContain('Changed just before leaving')

  await library.duplicateDiagram(sequence)
  expect(get().name).toBe('Sequence diagram copy')
  await library.renameDiagram('mine', 'Renamed')
  expect((await list()).map((d) => d.name).toSorted()).toEqual(['Renamed', 'Sequence diagram', 'Sequence diagram copy'])

  await library.deleteDiagram(get().id)
  expect(get().id).not.toBe('')
  expect(await list()).toHaveLength(2)
  get().toast?.action?.run()
  await vi.waitFor(() => expect(get().name).toBe('Sequence diagram copy'))
  expect(await list()).toHaveLength(3)

  for (const { id } of await list()) await library.deleteDiagram(id)
  expect((await list()).map((d) => d.name)).toEqual(['Untitled'])
})
