import { create } from 'zustand'
import { DiagramError, drawDiagram, redraw, type Range, type Scene } from '../mermaid/engine'
import * as flow from '../mermaid/flow-edit'
import { freeSpot, type Positions } from '../mermaid/layout'
import { replaceRanges } from '../mermaid/text-edit'
import type { Scheme } from '../mermaid/theme'
import { canAnimate, ease, GLIDE_MS } from './motion'
import { align, boxAt, type Guide } from './align'

/** What is saved. The code is the diagram; positions are only for shapes that were moved by hand. */
export interface Doc {
  code: string
  /** Centres of shapes, or null while Mermaid arranges the diagram itself. */
  positions: Positions | null
}
export type SaveState = 'saved' | 'saving' | 'failed'
export interface Move {
  id: string
  x: number
  y: number
}
/** Text being typed on the canvas, over the place it is drawn. */
export interface Editing {
  /** A shape, line or group of a flowchart. Otherwise the text is changed at `ranges`. */
  id: string | null
  ranges: Range[]
  text: string
  label: string
  x: number
  y: number
  width: number
}
export interface Toast {
  text: string
  action?: { label: string; run: () => void }
}

const HISTORY_LIMIT = 200
/** Edits of the same kind closer together than this are one undo step. */
const BURST_MS = 900
/** Shapes that Mermaid draws without text. */
export const TEXTLESS = new Set(['sm-circ', 'fr-circ', 'f-circ', 'fork', 'hourglass', 'bolt', 'cross-circ'])

export interface State {
  id: string
  name: string
  doc: Doc
  past: Doc[]
  future: Doc[]
  /** The last version that could be drawn. Behind `doc` while the code has a mistake. */
  scene: Scene | null
  /** Where the shapes are gliding to, while they do. */
  arriving: Scene | null
  /** The parts of a flowchart, or null for other types and for code with a mistake. */
  flow: flow.Flow | null
  error: string | null
  scheme: Scheme
  /** Asks the canvas to bring the whole diagram into view once it is drawn. */
  needsFit: boolean
  selected: string[]
  editing: Editing | null
  /** The shape the next click on the canvas adds. */
  tool: string | null
  guides: Guide[]
  /** A part of the code to show in the code panel. */
  reveal: Range | null
  toast: Toast | null
  save: SaveState
  /** The document as it was when the current drag began. */
  dragStart: Doc | null
  burst: { tag: string; at: number } | null

  load: (diagram: { id: string; name: string; doc: Doc }) => void
  rename: (name: string) => void
  setScheme: (scheme: Scheme) => void
  setCode: (code: string) => void
  addNode: (shape: string, at: { x: number; y: number }, from?: string) => void
  /** Adds a step after a shape and starts typing its text. */
  addNext: (from: string) => void
  connect: (source: string, target: string) => boolean
  /** Give a tag while the text is still being typed, so that it all becomes one undo step. */
  setText: (id: string, text: string, tag?: string) => void
  replaceText: (ranges: readonly Range[], text: string) => Promise<void>
  setShape: (id: string, shape: string) => void
  setLine: (id: string, change: Parameters<typeof flow.setLine>[2]) => void
  setColours: (ids: string[], colours: Parameters<typeof flow.setColours>[2]) => void
  setDirection: (direction: flow.FlowDirection) => void
  group: (ids: string[]) => void
  remove: (ids: string[]) => void
  tidy: () => void
  drag: (moves: Move[]) => void
  endDrag: () => void
  nudge: (ids: string[], dx: number, dy: number) => void
  undo: () => void
  redo: () => void
  select: (ids: string[]) => void
  edit: (id: string) => void
  startTyping: (editing: Editing | null) => void
  finishTyping: (text: string) => void
  pickTool: (tool: string | null) => void
  showCode: (range: Range | null) => void
  say: (toast: Toast | null) => void
}

const round = ({ x, y }: { x: number; y: number }) => ({ x: Math.round(x), y: Math.round(y) })

const DEFAULT_TEXT: Record<string, string> = { stadium: 'Done', diam: 'Question?', cyl: 'Data' }

const emptySession = {
  past: [],
  future: [],
  scene: null,
  arriving: null,
  flow: null,
  error: null,
  needsFit: true,
  selected: [],
  editing: null,
  tool: null,
  guides: [],
  reveal: null,
  dragStart: null,
  burst: null,
}

/** Whether the canvas may change the code: a flowchart without mistakes. */
export const canEdit = (s: State) => s.flow !== null && s.error === null
/** Whether what is drawn is what the code says, so shapes can be moved. */
export const canMove = (s: State) => s.scene !== null && s.scene.movable && s.scene.code === s.doc.code && !s.error

export const useLagoon = create<State>()((set, get, api) => {
  let turn = 0
  /** Counts glides apart from drawings, so that one goes on to its end while newer code is drawn or refused. */
  let glide = 0

  const known = (ids: string[], scene: Scene | null, parts: flow.Flow | null) => {
    const all = new Set(
      parts
        ? [...parts.nodes, ...parts.lines, ...parts.groups].map((p) => p.id)
        : scene && [...scene.nodes, ...scene.groups, ...scene.edges].map((p) => p.id),
    )
    return ids.every((id) => all.has(id)) ? ids : ids.filter((id) => all.has(id))
  }

  /** A diagram that shares nothing with the last one should come into view. */
  const isNew = (next: Scene, last: Scene | null) => {
    if (!last || next.type !== last.type) return true
    if (!next.nodes.length || !last.nodes.length) return false
    const before = new Set(last.nodes.map((n) => n.id))
    return !next.nodes.some((n) => before.has(n.id))
  }

  /** Shows a drawing. Shapes that were already there glide from their old places to the new ones. */
  const arrive = (next: Scene, rest: Partial<State>) => {
    const mine = ++glide
    const from = new Map((get().scene?.nodes ?? []).map((n) => [n.id, n]))
    const moved = next.nodes.some((n) => {
      const old = from.get(n.id)
      return old && Math.hypot(old.x - n.x, old.y - n.y) > 12
    })
    if (!moved || !next.movable || !canAnimate()) {
      set({ ...rest, scene: next, arriving: null })
      return
    }
    const at = (t: number) =>
      redraw(
        next,
        Object.fromEntries(
          next.nodes.map((n) => {
            const old = from.get(n.id) ?? n
            return [n.id, { x: old.x + (n.x - old.x) * t, y: old.y + (n.y - old.y) * t }]
          }),
        ),
      )
    const began = performance.now()
    set({ ...rest, scene: at(0), arriving: next })
    const step = () => {
      if (mine !== glide) return
      const t = Math.min(1, (performance.now() - began) / GLIDE_MS)
      if (t === 1) set({ scene: next, arriving: null })
      else {
        set({ scene: at(ease(t)) })
        requestAnimationFrame(step)
      }
    }
    requestAnimationFrame(step)
  }

  /** Draws the document. Moving shapes is drawn at once; new code waits for its diagram type to load. */
  const show = async () => {
    const mine = ++turn
    const { doc, scheme, scene } = get()
    if (scene && scene.code === doc.code && scene.scheme === scheme) {
      arrive(redraw(scene, doc.positions), { error: null })
      return
    }
    try {
      const next = await drawDiagram(doc.code, doc.positions, scheme)
      if (mine !== turn) return
      const state = get()
      arrive(next, {
        error: null,
        needsFit: state.needsFit || isNew(next, state.scene),
        selected: known(state.selected, next, state.flow),
      })
    } catch (error) {
      if (mine === turn) set({ error: error instanceof DiagramError ? error.message : String(error) })
    }
  }

  const present = (doc: Doc, rest: Partial<State>) => {
    const parts = doc.code === get().doc.code ? get().flow : flow.readFlow(doc.code)
    set({ ...rest, doc, flow: parts, selected: parts ? known(rest.selected ?? get().selected, null, parts) : get().selected })
    void show()
  }

  /** Records a finished edit. Every change that can be undone goes through here. */
  const commit = (doc: Doc, tag = '', rest: Partial<State> = {}) => {
    const { past, burst, doc: before } = get()
    const now = Date.now()
    const joins = tag !== '' && burst?.tag === tag && now - burst.at < BURST_MS
    present(doc, {
      past: joins ? past : [...past, before].slice(-HISTORY_LIMIT),
      future: [],
      burst: tag ? { tag, at: now } : null,
      ...rest,
    })
  }

  /** An edit from the canvas. It is refused if it would leave code that no longer works. */
  const change = (code: string, rest: Partial<State> = {}, positions = get().doc.positions, tag = ''): boolean => {
    const { doc } = get()
    if (!canEdit(get()) || code === doc.code) return false
    if (!flow.readFlow(code)) {
      set({ toast: { text: 'That change doesn’t work in this diagram. Try it in the code.' } })
      return false
    }
    commit({ code, positions }, tag, rest)
    return true
  }

  /** Every shape's place as drawn now, to hold them still while one of them moves. */
  const frozen = (): Positions => {
    const { doc } = get()
    const scene = get().arriving ?? get().scene
    return { ...Object.fromEntries((scene?.nodes ?? []).map((n) => [n.id, round(n)])), ...doc.positions }
  }

  /** A moved group takes everything inside it along. */
  const expand = (moves: Move[]): Move[] => {
    const { scene } = get()
    if (!scene) return []
    const out = new Map(moves.filter((m) => scene.nodes.some((n) => n.id === m.id)).map((m) => [m.id, m]))
    const parents = new Map(scene.groups.map((g) => [g.id, g.parent]))
    for (const move of moves) {
      const from = scene.groups.find((g) => g.id === move.id)
      if (!from) continue
      for (const n of scene.nodes) {
        let parent = n.parent
        while (parent && parent !== from.id) parent = parents.get(parent)
        if (parent && !out.has(n.id)) out.set(n.id, { id: n.id, x: n.x + move.x - from.x, y: n.y + move.y - from.y })
      }
    }
    return [...out.values()]
  }

  const place = (moves: Move[]): Positions => ({
    ...frozen(),
    ...Object.fromEntries(expand(moves).map((m) => [m.id, round(m)])),
  })

  const travel = (from: 'past' | 'future') => {
    const state = get()
    const doc = state[from].at(-1)
    if (!doc || state.dragStart) return
    const to = from === 'past' ? 'future' : 'past'
    present(doc, { [from]: state[from].slice(0, -1), [to]: [...state[to], state.doc], burst: null, editing: null })
  }

  return {
    id: '',
    name: '',
    doc: { code: 'flowchart LR\n', positions: null },
    ...emptySession,
    scheme: 'light',
    toast: null,
    save: 'saved',

    load: ({ id, name, doc }) => {
      glide++
      set({ ...emptySession, id, name, doc, flow: flow.readFlow(doc.code) })
      void show()
    },
    rename: (name) => set({ name }),
    setScheme: (scheme) => {
      if (scheme === get().scheme) return
      set({ scheme })
      if (get().id) void show()
    },

    setCode: (code) => {
      const { doc } = get()
      if (code !== doc.code) commit({ ...doc, code }, 'code')
    },

    addNode: (shape, at, from) => {
      const { scene, doc } = get()
      if (!canEdit(get())) return
      const text = TEXTLESS.has(shape) ? '' : (DEFAULT_TEXT[shape] ?? 'New step')
      const spot = round(from ? freeSpot(scene?.nodes ?? [], { ...at, width: 110, height: 44 }) : at)
      const group = boxAt(scene?.groups ?? [], spot.x, spot.y)?.id
      const made = flow.addNode(doc.code, { shape, text, from, group })
      change(
        made.code,
        {
          selected: [made.id],
          tool: null,
          editing: text ? { id: made.id, ranges: [], text, label: 'Shape text', ...spot, width: 90 } : null,
        },
        { ...frozen(), [made.id]: spot },
      )
    },

    addNext: (from) => {
      const { doc, scene } = get()
      const group = scene?.nodes.find((n) => n.id === from)?.parent
      const made = flow.addNode(doc.code, { shape: 'rect', text: 'New step', from, group })
      // Without a place of its own, the new shape goes where Mermaid or the layout puts it.
      if (!change(made.code, { selected: [made.id], needsFit: true })) return
      const added = get().doc
      const stop = api.subscribe((state) => {
        const drawn = state.scene?.nodes.some((n) => n.id === made.id)
        if (state.doc === added && !drawn) return
        stop()
        if (state.doc === added) state.edit(made.id)
      })
    },

    connect: (source, target) => {
      const { flow: parts, doc } = get()
      if (source === target || parts?.lines.some((l) => l.source === source && l.target === target)) return false
      return change(flow.connect(doc.code, source, target))
    },

    setText: (id, text, tag) => {
      const { flow: parts, doc } = get()
      const clean = text.trim()
      const node = parts?.nodes.find((n) => n.id === id)
      const line = parts?.lines.find((l) => l.id === id)
      const group = parts?.groups.find((g) => g.id === id)
      if (node && clean && clean !== node.text) change(flow.setNodeText(doc.code, id, clean), {}, doc.positions, tag)
      else if (line && clean !== line.text) change(flow.setLine(doc.code, id, { text: clean }), {}, doc.positions, tag)
      else if (group && clean && clean !== group.title) change(flow.setGroupTitle(doc.code, id, clean), {}, doc.positions, tag)
    },

    replaceText: async (ranges, text) => {
      const { doc, scheme, scene } = get()
      const code = replaceRanges(doc.code, ranges, text.trim())
      if (!text.trim() || code === doc.code) return
      try {
        const next = await drawDiagram(code, null, scheme)
        if (get().doc !== doc) return
        // A shape's id can come from its name, so a renamed one has to take its place along.
        let { positions } = doc
        if (positions && scene) {
          const missing = scene.nodes.filter((n) => !next.nodes.some((m) => m.id === n.id))
          const added = next.nodes.filter((n) => !scene.nodes.some((m) => m.id === n.id))
          if (missing.length === 1 && added.length === 1 && positions[missing[0].id])
            positions = { ...positions, [added[0].id]: positions[missing[0].id] }
        }
        commit({ code, positions })
      } catch {
        set({ toast: { text: `“${text.trim()}” doesn’t work there, so nothing was changed.` } })
      }
    },

    setShape: (id, shape) => void change(flow.setNodeShape(get().doc.code, id, shape)),
    setLine: (id, edit) => void change(flow.setLine(get().doc.code, id, edit)),
    setColours: (ids, colours) =>
      void change(ids.reduce((code, id) => flow.setColours(code, id, colours), get().doc.code)),
    setDirection: (direction) => void change(flow.setDirection(get().doc.code, direction), { needsFit: true }, null),
    group: (ids) => {
      const made = flow.group(get().doc.code, ids, 'Group')
      if (change(made.code, { selected: [made.id] })) get().edit(made.id)
    },

    remove: (ids) => {
      if (!ids.length) return
      if (canEdit(get())) change(flow.remove(get().doc.code, ids))
      else if (!get().error) set({ toast: { text: 'In this type of diagram, delete things in the code.' } })
    },

    tidy: () => {
      const { doc } = get()
      if (doc.positions) commit({ ...doc, positions: null }, '', { needsFit: true })
    },

    drag: (moves) => {
      const { doc, dragStart, scene } = get()
      if (!canMove(get()) || !scene) return
      let guides: Guide[] = []
      if (moves.length === 1) {
        const current = scene.nodes.find((n) => n.id === moves[0].id)
        if (current) {
          const snapped = align({ ...current, ...moves[0] }, scene.nodes.filter((n) => n !== current))
          moves = [{ id: current.id, x: snapped.x, y: snapped.y }]
          guides = snapped.guides
        }
      }
      const positions = place(moves)
      turn++
      glide++
      set({ doc: { ...doc, positions }, scene: redraw(scene, positions), arriving: null, dragStart: dragStart ?? doc, guides })
    },

    endDrag: () => {
      const { doc, dragStart, past } = get()
      if (!dragStart) return
      set({ dragStart: null, guides: [], past: [...past, dragStart].slice(-HISTORY_LIMIT), future: [], burst: null, doc })
    },

    nudge: (ids, dx, dy) => {
      const { doc } = get()
      const scene = get().arriving ?? get().scene
      if (!canMove(get()) || !scene) return
      const moves = [...scene.nodes, ...scene.groups].filter((n) => ids.includes(n.id)).map((n) => ({ id: n.id, x: n.x + dx, y: n.y + dy }))
      if (moves.length) commit({ ...doc, positions: place(moves) }, 'nudge')
    },

    undo: () => travel('past'),
    redo: () => travel('future'),
    select: (selected) => set({ selected }),

    edit: (id) => {
      const { flow: parts, scene } = get()
      if (!canEdit(get()) || !parts) return
      const node = parts.nodes.find((n) => n.id === id)
      const line = parts.lines.find((l) => l.id === id)
      const group = parts.groups.find((g) => g.id === id)
      const box = [...(scene?.nodes ?? []), ...(scene?.groups ?? [])].find((b) => b.id === id)
      const edge = scene?.edges.find((e) => e.id === id)
      if (node && !TEXTLESS.has(node.shape))
        set({ editing: { id, ranges: [], text: node.text, label: 'Shape text', x: box?.x ?? 0, y: box?.y ?? 0, width: Math.max(70, (box?.width ?? 90) - 20) } })
      else if (group)
        set({ editing: { id, ranges: [], text: group.title, label: 'Group title', x: box?.x ?? 0, y: box ? box.y - box.height / 2 + 16 : 0, width: 90 } })
      else if (line && edge) {
        const at = edge.label ?? middle(edge.points)
        set({ editing: { id, ranges: [], text: line.text, label: 'Connection label', ...at, width: 70 } })
      }
    },
    startTyping: (editing) => set({ editing }),
    finishTyping: (text) => {
      const { editing } = get()
      if (!editing) return
      set({ editing: null })
      if (editing.id) get().setText(editing.id, text)
      else if (text !== editing.text) void get().replaceText(editing.ranges, text)
    },
    pickTool: (tool) => {
      if (!tool || canEdit(get())) set({ tool, selected: tool ? [] : get().selected, editing: null })
    },
    showCode: (reveal) => set({ reveal }),
    say: (toast) => set({ toast }),
  }
})

/** The point halfway along a line. */
export function middle(points: readonly { x: number; y: number }[]): { x: number; y: number } {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y))
  let left = lengths.reduce((a, b) => a + b, 0) / 2
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i]) {
      const t = lengths[i] ? left / lengths[i] : 0
      return { x: points[i].x + (points[i + 1].x - points[i].x) * t, y: points[i].y + (points[i + 1].y - points[i].y) * t }
    }
    left -= lengths[i]
  }
  return points[0] ?? { x: 0, y: 0 }
}
