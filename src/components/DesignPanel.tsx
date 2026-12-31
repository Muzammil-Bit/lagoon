import { useState } from 'react'
import { kindOf } from '../mermaid/templates'
import { canEdit, canMove, TEXTLESS, useLagoon } from '../model/store'
import { DIRECTIONS } from './directions'
import { Icon, TextButton } from './Icon'
import { LineEnds, LineStyles, Swatches } from './Properties'
import { ShapePicker, ShapeRow } from './ShapePicker'
import { shapeName } from './shapes'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="section" aria-label={title}>
      <h3>{title}</h3>
      {children}
    </section>
  )
}

/** Changes the diagram on every key. An empty field keeps the last text, because a shape needs some. */
function TextField({ id, label, text, optional }: { id: string; label: string; text: string; optional?: boolean }) {
  const [typed, setTyped] = useState(text)
  const [seen, setSeen] = useState(text)
  if (text !== seen) {
    setSeen(text)
    if (typed.trim() !== text) setTyped(text)
  }
  return (
    <textarea
      className="field"
      aria-label={label}
      placeholder={optional ? 'None' : undefined}
      rows={Math.min(5, typed.split('\n').length)}
      value={typed}
      onChange={(event) => {
        setTyped(event.target.value)
        useLagoon.getState().setText(id, event.target.value, `text ${id}`)
      }}
      onBlur={() => setTyped(text)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
    />
  )
}

function ShapeChoice({ current, onPick }: { current: string; onPick: (shape: string) => void }) {
  const [all, setAll] = useState(false)
  const Choice = all ? ShapePicker : ShapeRow
  return (
    <Section title="Shape">
      <Choice current={current} onPick={onPick} />
      <button type="button" className="box" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Fewer shapes' : 'All shapes'}
      </button>
    </Section>
  )
}

function Tips({ tips }: { tips: string[] }) {
  return (
    <Section title="How to edit">
      <ul className="tips">
        {tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </Section>
  )
}

function Whole() {
  const direction = useLagoon((s) => s.flow?.direction ?? 'LR')
  return (
    <>
      <Section title="Direction">
        <div className="directions">
          {DIRECTIONS.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={id === direction} onClick={() => useLagoon.getState().setDirection(id)}>
              <Icon name={id} />
              {name}
            </button>
          ))}
        </div>
      </Section>
      <Tips
        tips={[
          'Drag a shape from the toolbar onto the canvas.',
          'Point at a shape and drag from one of its dots to connect it.',
          'Double-click a shape or line to change its text.',
          'Click a shape or line to change how it looks here.',
        ]}
      />
    </>
  )
}

/** Everything about the selected part of a flowchart, or about the whole diagram. */
export function DesignPanel({ onOpenCode }: { onOpenCode: () => void }) {
  const flow = useLagoon((s) => s.flow)
  const selected = useLagoon((s) => s.selected)
  const editable = useLagoon(canEdit)
  const movable = useLagoon(canMove)
  const broken = useLagoon((s) => s.error !== null)
  const kind = useLagoon((s) => kindOf(s.doc.code))

  if (!editable || !flow)
    return (
      <div className="design">
        {broken ? (
          <Section title="The code has a mistake">
            <p className="about">Fix it in the code to go on editing here.</p>
          </Section>
        ) : (
          <Tips
            tips={[
              ...(movable ? ['Drag shapes to move them.'] : []),
              'Double-click text on the canvas to change it.',
              `Add and remove parts of a ${kind} in the code.`,
            ]}
          />
        )}
        <button type="button" className="box" onClick={onOpenCode}>
          <Icon name="code" />
          Open code
        </button>
      </div>
    )

  const nodes = flow.nodes.filter((n) => selected.includes(n.id))
  const lines = flow.lines.filter((l) => selected.includes(l.id))
  const groups = flow.groups.filter((g) => selected.includes(g.id))
  const count = nodes.length + lines.length + groups.length
  const [node] = nodes
  const [line] = lines
  const [group] = groups
  const { addNext, remove, setShape, group: makeGroup } = useLagoon.getState()

  if (!count) return <div className="design"><Whole /></div>

  const title = count > 1 ? `${count} selected` : node ? shapeName(node.shape) : line ? 'Line' : 'Group'
  return (
    <div className="design">
      <div className="design-head">
        <h2>{title}</h2>
        <TextButton icon={count === 1 && group ? 'ungroup' : 'remove'} label={count === 1 && group ? 'Ungroup' : 'Delete'} hint="Delete" onClick={() => remove(selected)} />
      </div>
      {count === 1 && node && !TEXTLESS.has(node.shape) && (
        <Section title="Text">
          <TextField key={node.id} id={node.id} label="Text" text={node.text} />
        </Section>
      )}
      {count === 1 && line && (
        <Section title="Label">
          <TextField key={line.id} id={line.id} label="Label" text={line.text} optional />
        </Section>
      )}
      {count === 1 && group && (
        <Section title="Title">
          <TextField key={group.id} id={group.id} label="Title" text={group.title} />
        </Section>
      )}
      {count === 1 && node && (
        <ShapeChoice key={node.id} current={node.shape} onPick={(shape) => setShape(node.id, shape)} />
      )}
      {nodes.length === count && (
        <Section title="Colour">
          <Swatches ids={nodes.map((n) => n.id)} />
        </Section>
      )}
      {count === 1 && line && (
        <>
          <Section title="Line">
            <LineStyles line={line} />
          </Section>
          <Section title="Ends">
            <LineEnds line={line} />
          </Section>
        </>
      )}
      {count === 1 && node && (
        <button type="button" className="box" title="Add a connected step (N)" onClick={() => addNext(node.id)}>
          <Icon name="next" />
          Add next step
        </button>
      )}
      {nodes.length > 1 && nodes.length === count && (
        <button type="button" className="box" onClick={() => makeGroup(nodes.map((n) => n.id))}>
          <Icon name="group" />
          Group
        </button>
      )}
    </div>
  )
}
