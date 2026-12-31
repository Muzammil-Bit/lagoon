import { useReactFlow, useViewport } from '@xyflow/react'
import type { ReactNode } from 'react'
import { canAnimate } from '../model/motion'
import { canEdit, canMove, useLagoon } from '../model/store'
import { useAddInView } from './add'
import { SHAPE_DRAG } from './drag'
import { useFit } from './fit'
import { Icon, IconButton, TextButton, type IconName } from './Icon'
import { keys } from './keys'
import { Popup } from './Popup'
import { ShapePicker } from './ShapePicker'
import { shapeName } from './shapes'

const TOOLS: { shape: string; icon: IconName; label: string; hint: string }[] = [
  { shape: 'rect', icon: 'rect', label: 'Step', hint: 'R' },
  { shape: 'diam', icon: 'diam', label: 'Decision', hint: 'D' },
  { shape: 'stadium', icon: 'stadium', label: 'Start or end', hint: 'O' },
]

function FlowTools() {
  const tool = useLagoon((s) => s.tool)
  const addInView = useAddInView()
  // A click from the keyboard has no pointer to place the shape with.
  const pick = (shape: string, byKeyboard: boolean) => (byKeyboard ? addInView(shape) : useLagoon.getState().pickTool(shape))

  return (
    <>
      <TextButton icon="select" label="Select" hint="V" aria-pressed={!tool} onClick={() => useLagoon.getState().pickTool(null)} />
      <span className="divider" />
      {TOOLS.map(({ shape, icon, label, hint }) => (
        <TextButton
          key={shape}
          icon={icon}
          label={label}
          hint={hint}
          aria-pressed={tool === shape}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(SHAPE_DRAG, shape)
            event.dataTransfer.effectAllowed = 'copy'
          }}
          onClick={(event) => pick(shape, event.detail === 0)}
        />
      ))}
      <Popup
        button={(props) => (
          <TextButton icon="shapes" label="More shapes" aria-pressed={tool !== null && !TOOLS.some((t) => t.shape === tool)} {...props} />
        )}
      >
        {(close) => (
          <ShapePicker
            onPick={(shape) => {
              close()
              pick(shape, false)
            }}
          />
        )}
      </Popup>
    </>
  )
}

interface ToolbarProps {
  leaving: boolean
  motion: string
  codeOpen: boolean
  onOpenCode: () => void
  children?: ReactNode
}

/** What can be added, and undo, in a small bar that floats over the bottom of the canvas. */
export function Toolbar({ leaving, motion, codeOpen, onOpenCode, children }: ToolbarProps) {
  const editable = useLagoon(canEdit)
  const movable = useLagoon(canMove)
  const moved = useLagoon((s) => s.doc.positions !== null)
  const broken = useLagoon((s) => s.error !== null)
  const drawn = useLagoon((s) => s.scene !== null)
  const canUndo = useLagoon((s) => s.past.length > 0)
  const canRedo = useLagoon((s) => s.future.length > 0)

  return (
    <div className={`toolbar popover ${motion}`} role="toolbar" aria-label="Tools" aria-hidden={leaving || undefined} inert={leaving}>
      {broken ? (
        <p className="notice" role="status">
          <Icon name="warning" />
          {drawn ? 'The code has a mistake. This is the last version that worked.' : 'The code has a mistake. There is nothing to show yet.'}
        </p>
      ) : editable ? (
        <FlowTools />
      ) : (
        drawn && <p className="hint">{movable ? 'Drag shapes to move them. Double-click text to change it.' : 'Double-click text to change it.'}</p>
      )}
      {!codeOpen && !editable && <TextButton className="named" icon="code" label={broken ? 'Fix in code' : 'Edit code'} onClick={onOpenCode} />}
      {!broken && (editable || movable) && (
        <TextButton
          icon="tidy"
          label="Tidy up"
          disabled={!moved}
          title={moved ? 'Let Mermaid arrange the diagram again' : 'The diagram is already arranged by Mermaid'}
          onClick={() => useLagoon.getState().tidy()}
        />
      )}
      <span className="divider" />
      <IconButton icon="undo" label="Undo" hint={keys('Z')} disabled={!canUndo} onClick={() => useLagoon.getState().undo()} />
      <IconButton icon="redo" label="Redo" hint={keys('Shift Z')} disabled={!canRedo} onClick={() => useLagoon.getState().redo()} />
      {children}
    </div>
  )
}

/** At the end of the toolbar in zen mode, where the tools can be hidden too. */
export function ZenButtons({ onHide, onLeave }: { onHide: () => void; onLeave: () => void }) {
  return (
    <>
      <span className="divider" />
      <IconButton icon="hide" label="Hide controls" hint="H" onClick={onHide} />
      <IconButton icon="close" label="Leave zen mode" hint="Z" onClick={onLeave} />
    </>
  )
}

/** What zen mode keeps in the corners: the way back to hidden controls, and a warning when work could be lost. */
export function ZenCorners({ controls, onShow }: { controls: boolean; onShow: () => void }) {
  const failed = useLagoon((s) => s.save === 'failed')
  return (
    <>
      {failed && (
        <span className="save failed zen-save" role="status">
          Not saved
        </span>
      )}
      {!controls && <IconButton className="icon-button zen-show" icon="eye" label="Show controls" hint="H" onClick={onShow} />}
    </>
  )
}

/** Controls that float over the canvas: zoom, and what to do next while adding or starting out. */
export function CanvasControls({ zoomShown }: { zoomShown: boolean }) {
  const { zoomIn, zoomOut } = useReactFlow()
  const { zoom } = useViewport()
  const fit = useFit()
  const addInView = useAddInView()
  const tool = useLagoon((s) => s.tool)
  const empty = useLagoon((s) => canEdit(s) && s.flow!.nodes.length === 0 && s.flow!.groups.length === 0)

  return (
    <>
      {tool ? (
        <div className="placing-hint popover">
          Click on the canvas to place “{shapeName(tool)}”
          <button type="button" className="ghost" onClick={() => useLagoon.getState().pickTool(null)}>
            Cancel
          </button>
        </div>
      ) : (
        empty && (
          <div className="empty">
            <Icon name="shapes" />
            <p>This flowchart has no shapes yet.</p>
            <button type="button" className="box" onClick={() => addInView('stadium')}>
              Add the first shape
            </button>
          </div>
        )
      )}
      {zoomShown && (
        <div className="zoom popover">
          <IconButton icon="minus" label="Zoom out" onClick={() => zoomOut({ duration: canAnimate() ? 160 : 0 })} />
          <button type="button" className="percent" aria-label="Fit diagram" title="Fit diagram" onClick={() => fit(true)}>
            {Math.round(zoom * 100)}%
          </button>
          <IconButton icon="plus" label="Zoom in" onClick={() => zoomIn({ duration: canAnimate() ? 160 : 0 })} />
        </div>
      )}
    </>
  )
}
