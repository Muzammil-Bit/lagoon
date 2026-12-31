import { useViewport } from '@xyflow/react'
import type { Box } from '../mermaid/route'
import { canEdit, middle, TEXTLESS, useLagoon } from '../model/store'
import { IconButton, TextButton } from './Icon'
import { Popup } from './Popup'
import { LineEnds, LineStyles, Swatches } from './Properties'
import { ShapePicker } from './ShapePicker'

/** Moves the bar sideways where it would stick out of the canvas. */
function keepInside(bar: HTMLElement | null) {
  if (!bar?.parentElement) return
  const half = bar.offsetWidth / 2 + 8
  const at = parseFloat(bar.style.left)
  bar.style.translate = `${Math.max(half, Math.min(bar.parentElement.clientWidth - half, at)) - at}px`
}

/** What can be done with the selected parts of a flowchart, floating above them. */
export function SelectionBar() {
  const { x, y, zoom } = useViewport()
  const selected = useLagoon((s) => s.selected)
  const scene = useLagoon((s) => s.scene)
  const flow = useLagoon((s) => s.flow)
  const hidden = useLagoon((s) => !canEdit(s) || s.editing !== null || s.dragStart !== null)
  if (hidden || !scene || !flow || !selected.length) return null

  const nodes = flow.nodes.filter((n) => selected.includes(n.id))
  const lines = flow.lines.filter((l) => selected.includes(l.id))
  const groups = flow.groups.filter((g) => selected.includes(g.id))
  const boxes: Box[] = [...scene.nodes, ...scene.groups].filter((b) => selected.includes(b.id))
  if (!boxes.length)
    for (const e of scene.edges)
      if (selected.includes(e.id)) boxes.push({ ...(e.label ?? middle(e.points)), width: 0, height: 24 })
  if (!boxes.length) return null

  const left = Math.min(...boxes.map((b) => b.x - b.width / 2))
  const right = Math.max(...boxes.map((b) => b.x + b.width / 2))
  const top = Math.min(...boxes.map((b) => b.y - b.height / 2)) * zoom + y
  const bottom = Math.max(...boxes.map((b) => b.y + b.height / 2)) * zoom + y
  const above = top > 62
  const { edit, remove, setShape, group, addNext } = useLagoon.getState()
  const only = nodes.length + lines.length + groups.length === 1
  const [node] = nodes
  const [line] = lines

  return (
    <div
      // A new function each time, so that it also runs when the selection or the view moves.
      ref={(bar) => keepInside(bar)}
      className={`popover selection-bar ${above ? 'above' : ''}`}
      role="toolbar"
      aria-label="Selection"
      style={{ left: ((left + right) / 2) * zoom + x, top: above ? top - 14 : bottom + 14 }}
    >
      {only && node && <TextButton icon="next" label="Next step" hint="N" onClick={() => addNext(node.id)} />}
      {only && node && (
        <Popup button={(props) => <IconButton icon="shapes" label="Change shape" {...props} />}>
          {(close) => (
            <ShapePicker
              current={node.shape}
              onPick={(shape) => {
                close()
                setShape(node.id, shape)
              }}
            />
          )}
        </Popup>
      )}
      {nodes.length > 0 && !lines.length && !groups.length && (
        <Popup button={(props) => <IconButton icon="colour" label="Colour" {...props} />}>
          {(close) => (
            <Swatches ids={nodes.map((n) => n.id)} onPick={close} />
          )}
        </Popup>
      )}
      {only && line && (
        <Popup button={(props) => <IconButton icon="line" label="Line style" {...props} />}>
          {() => (
            <div className="line-options">
              <LineStyles line={line} />
              <LineEnds line={line} />
            </div>
          )}
        </Popup>
      )}
      {nodes.length > 1 && !lines.length && <IconButton icon="group" label="Group" onClick={() => group(nodes.map((n) => n.id))} />}
      {only && !(node && TEXTLESS.has(node.shape)) && (
        <IconButton icon="edit" label={line ? 'Edit label' : 'Edit text'} hint="Enter" onClick={() => edit(selected[0])} />
      )}
      <IconButton icon={only && groups.length ? 'ungroup' : 'remove'} label={only && groups.length ? 'Ungroup' : 'Delete'} hint="Delete" onClick={() => remove(selected)} />
    </div>
  )
}
