import {
  Background,
  ConnectionMode,
  Handle,
  Position,
  ReactFlow,
  useReactFlow,
  ViewportPortal,
  type Edge,
  type EdgeChangeset,
  type EdgeProps,
  type Node,
  type NodeChangeset,
  type NodeProps,
  type OnConnectEnd,
} from '@xyflow/react'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Range, Scene, SceneNode } from '../mermaid/engine'
import { locateText, namesFor, sourceOf } from '../mermaid/text-edit'
import { boxAt } from '../model/align'
import { canEdit, canMove, useLagoon, type Move } from '../model/store'
import { SHAPE_DRAG } from './drag'
import { MAX_ZOOM, MIN_ZOOM, useFit, useRefit } from './fit'
import { TextEditor } from './TextEditor'

type AreaNode = Node<{ group: boolean }, 'area'>
type HitEdge = Edge<{ path: string }, 'hit'>

const SIDES = [Position.Left, Position.Right, Position.Top, Position.Bottom]

/*
 * Mermaid draws the picture. On top of it React Flow has a see-through area for every shape, group
 * and line, which is what gets selected, dragged and connected.
 */
const Area = memo(function Area() {
  return SIDES.map((side) => <Handle key={side} id={side} type="source" position={side} />)
})

const Hit = memo(function Hit({ data }: EdgeProps<HitEdge>) {
  return <path className="react-flow__edge-interaction" d={data?.path} fill="none" strokeOpacity={0} strokeWidth={18} />
})

const nodeTypes = { area: Area as React.ComponentType<NodeProps<AreaNode>> }
const edgeTypes = { hit: Hit }

const Drawing = memo(function Drawing({ scene, highlight, fades }: { scene: Scene; highlight: string[]; fades: boolean }) {
  const { corner, width, height, svg, type } = scene
  const lines = highlight.map((id) => `.drawing [data-id="${CSS.escape(id)}"] path{stroke:var(--accent)}`).join('')
  return (
    <>
      <style>{lines}</style>
      <div
        className={`drawing ${/^(flowchart|graph)/.test(type) ? 'flat' : ''} ${fades ? 'fades' : ''}`}
        style={{ left: corner.x, top: corner.y, width, height }}
        // Mermaid's own output, which it has made safe.
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </>
  )
})

function selectionAfter(changes: NodeChangeset<AreaNode> | EdgeChangeset<HitEdge>) {
  const picks = changes.toArray().filter((c) => c.type === 'select')
  if (!picks.length) return
  const { selected, select } = useLagoon.getState()
  const next = new Set(selected)
  for (const pick of picks) {
    if (pick.selected) next.add(pick.id)
    else next.delete(pick.id)
  }
  select([...next])
}

function onNodesChange(changes: NodeChangeset<AreaNode>) {
  selectionAfter(changes)
  const dragging: Move[] = []
  let ended = false
  for (const change of changes.toArray()) {
    if (change.type !== 'position') continue
    if (change.dragging && change.position) dragging.push({ id: change.id, ...change.position })
    else if (useLagoon.getState().dragStart) ended = true
  }
  const state = useLagoon.getState()
  if (dragging.length) state.drag(dragging)
  if (ended) state.endDrag()
}

/** The drawn elements under a point, topmost first. */
const drawnAt = (x: number, y: number) => document.elementsFromPoint(x, y).filter((e) => e.closest('.drawing svg') && e.tagName !== 'svg')

/** The part of the code that drew what is under a point, or a flowchart's shape or line. */
function codeAt(scene: Scene, x: number, y: number, id: string | null): Range | null {
  const own = id ? document.querySelector(`.drawing [data-id="${CSS.escape(id)}"]`) : null
  for (const element of own ? [own] : drawnAt(x, y)) {
    const ast = element.closest('[data-ast]')?.getAttribute('data-ast') ?? null
    const range = sourceOf(scene, ast)
    if (range) return range
  }
  return null
}

/** React Flow redraws only what is a new object, so an area that did not change stays the same one. */
const areas = new Map<string, { key: string; node: AreaNode }>()

export function Canvas() {
  const scene = useLagoon((s) => s.scene)
  const flow = useLagoon((s) => s.flow)
  const selected = useLagoon((s) => s.selected)
  const guides = useLagoon((s) => s.guides)
  const editing = useLagoon((s) => s.editing)
  const placing = useLagoon((s) => s.tool !== null)
  const needsFit = useLagoon((s) => s.needsFit)
  const editable = useLagoon(canEdit)
  const movable = useLagoon(canMove)
  const { screenToFlowPosition } = useReactFlow()
  const fit = useFit()
  const refit = useRefit()
  // The diagram that the page loads with is simply there. Others fade in.
  const id = useLagoon((s) => s.id)
  const [loaded] = useState(id)
  const [switched, setSwitched] = useState(false)
  if (id !== loaded && !switched) setSwitched(true)
  const root = useRef<HTMLDivElement>(null)
  const ready = useLagoon((s) => s.scene !== null && s.scene.code === s.doc.code)

  useLayoutEffect(() => {
    if (!needsFit || !ready) return
    // A diagram that was just opened is simply there. One that changed shape stays in view as it does.
    fit(useLagoon.getState().arriving !== null)
    useLagoon.setState({ needsFit: false })
  }, [needsFit, ready, fit])

  // Opening a panel or turning a phone keeps a diagram that was whole in view whole.
  useEffect(() => {
    const watch = new ResizeObserver(refit)
    watch.observe(root.current!)
    return () => watch.disconnect()
  }, [refit])

  const nodes = useMemo(() => {
    if (!scene) return []
    const texts = new Map([...(flow?.nodes ?? []).map((n) => [n.id, n.text] as const), ...(flow?.groups ?? []).map((g) => [g.id, g.title] as const)])
    const parents = new Map(scene.groups.map((g) => [g.id, g.parent]))
    const depth = (id: string | undefined): number => (id ? 1 + depth(parents.get(id)) : 0)
    const next = new Map<string, { key: string; node: AreaNode }>()
    const area = (n: SceneNode, group: boolean): AreaNode => {
      const isSelected = selected.includes(n.id)
      const text = texts.get(n.id) || n.id
      const zIndex = group ? depth(n.id) : 60
      const key = [n.x, n.y, n.width, n.height, group, isSelected, text, zIndex].join()
      const old = areas.get(n.id)
      const size = { width: n.width, height: n.height }
      const node: AreaNode =
        old?.key === key
          ? old.node
          : {
              id: n.id,
              type: 'area',
              position: { x: n.x, y: n.y },
              data: { group },
              className: group ? 'group' : undefined,
              selected: isSelected,
              zIndex,
              ...size,
              measured: size,
              ariaLabel: group ? `${text}, group` : text,
            }
      next.set(n.id, { key, node })
      return node
    }
    const made = [...scene.groups.map((n) => area(n, true)), ...scene.nodes.map((n) => area(n, false))]
    areas.clear()
    for (const [id, made] of next) areas.set(id, made)
    return made
  }, [scene, flow, selected])

  const edges = useMemo(() => {
    const ids = new Set(nodes.map((n) => n.id))
    return (scene?.edges ?? [])
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e): HitEdge => {
        const label = e.label ? `M${e.label.x - 8} ${e.label.y}h16` : ''
        return {
          id: e.id,
          type: 'hit',
          source: e.source,
          target: e.target,
          selected: selected.includes(e.id),
          zIndex: 50,
          data: { path: `M${e.points.map((p) => `${p.x} ${p.y}`).join('L')}${label}` },
        }
      })
  }, [scene, selected, nodes])

  const highlight = useMemo(() => selected.filter((id) => scene?.edges.some((e) => e.id === id)), [selected, scene])

  const onConnectEnd: OnConnectEnd = (_event, connection) => {
    if (!connection.fromNode || connection.isValid) return
    const state = useLagoon.getState()
    const from = connection.fromNode.id
    const target = boxAt(state.scene?.nodes ?? [], connection.to.x, connection.to.y, 6)
    if (target) state.connect(from, target.id)
    else state.addNode('rect', connection.to, from)
  }

  const areaOf = (target: EventTarget) =>
    (target as Element).closest('.react-flow__node, .react-flow__edge')?.getAttribute('data-id') ?? null

  const onClick = (event: React.MouseEvent) => {
    const { tool, addNode, showCode } = useLagoon.getState()
    if ((event.target as Element).closest('.text-editor')) return
    if (tool) addNode(tool, screenToFlowPosition({ x: event.clientX, y: event.clientY }))
    else if (scene && ready) showCode(codeAt(scene, event.clientX, event.clientY, flow && areaOf(event.target)))
  }

  const onDoubleClick = (event: React.MouseEvent) => {
    const state = useLagoon.getState()
    if ((event.target as Element).closest('.text-editor') || !scene || !ready || state.error) return
    if (state.flow) {
      const id = areaOf(event.target)
      if (id) state.edit(id)
      return
    }
    const text = drawnAt(event.clientX, event.clientY)
      .map((e) => e.closest('text'))
      .find(Boolean)
    if (!text) return
    const row = (event.target as Element).closest('text > tspan') ?? text
    const ast = text.closest('[data-ast]')?.getAttribute('data-ast') ?? null
    // A name can wrap over several rows, so the whole text is tried before the row that was pressed.
    const shown = [[...text.childNodes].map((n) => n.textContent).join(' '), text.textContent ?? '', row.textContent ?? ''].flatMap(namesFor)
    for (const words of shown) {
      const ranges = locateText(scene, ast, words)
      if (!ranges.length) continue
      const box = text.getBoundingClientRect()
      const from = screenToFlowPosition({ x: box.left, y: box.top })
      const to = screenToFlowPosition({ x: box.right, y: box.bottom })
      const written = state.doc.code.slice(ranges[0].start, ranges[0].end)
      state.startTyping({ id: null, ranges, text: written, label: 'Text', x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, width: Math.max(70, to.x - from.x) })
      return
    }
    state.say({ text: 'This text is made from other parts of the code, so change it there.' })
    state.showCode(sourceOf(scene, ast))
  }

  return (
    <div
      ref={root}
      className={`canvas ${placing ? 'placing' : ''} ${editable ? 'editable' : ''}`}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onDragOver={(event) => editable && event.dataTransfer.types.includes(SHAPE_DRAG) && event.preventDefault()}
      onDrop={(event) => {
        const shape = event.dataTransfer.getData(SHAPE_DRAG)
        if (!shape) return
        event.preventDefault()
        useLagoon.getState().addNode(shape, screenToFlowPosition({ x: event.clientX, y: event.clientY }))
      }}
      // A link in a diagram would leave the page and is far too easy to press while editing.
      onClickCapture={(event) => (event.target as Element).closest('.drawing a') && event.preventDefault()}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodeOrigin={[0.5, 0.5]}
        onNodesChange={onNodesChange}
        onEdgesChange={selectionAfter}
        connectionMode={ConnectionMode.Loose}
        nodesConnectable={editable && !placing}
        nodesDraggable={movable && !placing}
        onConnect={({ source, target }) => useLagoon.getState().connect(source, target)}
        onConnectEnd={onConnectEnd}
        zIndexMode="manual"
        zoomOnDoubleClick={false}
        panOnScroll
        disableKeyboardA11y
        nodesFocusable
        edgesFocusable
        deleteKeyCode={null}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        attributionPosition="bottom-left"
      >
        <Background gap={20} size={1.5} color="var(--dots)" />
        <ViewportPortal>
          {scene && <Drawing scene={scene} highlight={highlight} fades={switched} />}
          {guides.map((g) => (
            <div
              key={g.axis}
              className={`guide ${g.axis}`}
              style={g.axis === 'x' ? { left: g.at, top: g.from, height: g.to - g.from } : { top: g.at, left: g.from, width: g.to - g.from }}
            />
          ))}
          {editing && <TextEditor key={`${editing.id} ${editing.ranges[0]?.start}`} editing={editing} />}
        </ViewportPortal>
      </ReactFlow>
    </div>
  )
}
