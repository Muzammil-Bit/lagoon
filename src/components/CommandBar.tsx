import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { groupOf, kindOf, TEMPLATES } from '../mermaid/templates'
import { BLANK, createDiagram, deleteDiagram, duplicateDiagram, openDiagram, watchDiagrams, type SavedDiagram } from '../model/library'
import { canEdit, TEXTLESS, useLagoon } from '../model/store'
import { useAddInView } from './add'
import { COLOURS } from './colours'
import { DIRECTIONS } from './directions'
import { EXPORTS, runExport } from './exports'
import { useFit } from './fit'
import { Icon, type IconName } from './Icon'
import { keys } from './keys'
import { SHAPES } from './shapes'

interface Command {
  id: string
  group: string
  name: string
  icon: IconName
  run: () => void
  hint?: string
  about?: string
  /** Other words people may look for it with. */
  words?: string
  /** Only listed once something is typed, because there are many like it. */
  onSearch?: boolean
}

interface CommandBarProps {
  listOpen: boolean
  onList: (open: boolean) => void
  inspectorOpen: boolean
  onInspector: (open: boolean) => void
  zen: boolean
  onZen: () => void
  onControls: () => void
  onNew: () => void
  onClose: () => void
}

const RECENT = 5
const BASIC: Record<string, [IconName, string]> = { rect: ['rect', 'R'], diam: ['diam', 'D'], stadium: ['stadium', 'O'] }

/** How well a command fits what was typed: lower is better, null is not at all. */
function rank({ name, group, about, words }: Command, search: string): number | null {
  const own = name.toLowerCase()
  const all = `${own} ${group} ${about ?? ''} ${words ?? ''}`.toLowerCase()
  if (!search.split(/\s+/).every((word) => all.includes(word))) return null
  if (own.startsWith(search)) return 0
  if (own.includes(` ${search}`)) return 1
  return own.includes(search) ? 2 : 3
}

function useCommands({ listOpen, onList, inspectorOpen, onInspector, zen, onZen, onControls, onNew }: CommandBarProps): Command[] {
  const [diagrams, setDiagrams] = useState<SavedDiagram[]>([])
  useEffect(() => watchDiagrams(setDiagrams), [])
  const state = useLagoon()
  const addInView = useAddInView()
  const fit = useFit()
  const { id, flow, selected } = state
  const parts = canEdit(state) ? flow : null
  const nodes = parts?.nodes.filter((n) => selected.includes(n.id)) ?? []
  const [node] = nodes
  const only = selected.length === 1
  const commands: Command[] = []
  const add = (group: string, ...more: (Omit<Command, 'group' | 'id'> | false | null | undefined)[]) => {
    for (const command of more) if (command) commands.push({ ...command, group, id: `command-${commands.length}` })
  }

  if (parts && selected.length)
    add(
      'Selection',
      only && node && { name: 'Add next step', icon: 'next', hint: 'N', run: () => state.addNext(node.id) },
      only && !(node && TEXTLESS.has(node.shape)) && { name: 'Change text', icon: 'edit', hint: 'Enter', words: 'rename label edit', run: () => state.edit(selected[0]) },
      nodes.length > 1 && nodes.length === selected.length && { name: 'Group', icon: 'group', run: () => state.group(nodes.map((n) => n.id)) },
      only && parts.groups.some((g) => g.id === selected[0])
        ? { name: 'Ungroup', icon: 'ungroup', hint: 'Delete', run: () => state.remove(selected) }
        : { name: 'Delete selection', icon: 'remove', hint: 'Delete', words: 'remove', run: () => state.remove(selected) },
      ...(nodes.length === selected.length
        ? Object.entries({ 'No colour': null, ...COLOURS }).map(
            ([name, colours]) =>
              ({
                name: colours ? `Colour it ${name.toLowerCase()}` : 'Remove colour',
                icon: 'colour',
                words: 'color fill',
                onSearch: true,
                run: () => state.setColours(nodes.map((n) => n.id), colours),
              }) as const,
          )
        : []),
    )
  add(
    'Diagrams',
    ...diagrams
      .filter((d) => d.id !== id)
      .map((d, i) => ({ name: d.name || 'Untitled', icon: groupOf(d.doc.code), about: kindOf(d.doc.code), words: 'open', onSearch: i >= RECENT, run: () => void openDiagram(d.id) })),
  )
  add(
    'This diagram',
    ...(parts
      ? SHAPES.toSorted((a, b) => Number(b.id in BASIC) - Number(a.id in BASIC)).map((shape) => ({
          name: `Add ${shape.name.toLowerCase()}`,
          icon: BASIC[shape.id]?.[0] ?? ('shapes' as const),
          hint: BASIC[shape.id]?.[1],
          words: `shape ${shape.id}`,
          onSearch: !(shape.id in BASIC),
          run: () => addInView(shape.id),
        }))
      : []),
    state.doc.positions !== null && !state.error && { name: 'Tidy up', icon: 'tidy', words: 'arrange layout automatic', run: state.tidy },
    ...(parts
      ? DIRECTIONS.filter(([direction]) => direction !== parts.direction).map(([direction, name]) => ({
          name: `Turn ${name.toLowerCase()}`,
          icon: direction,
          words: 'direction layout',
          onSearch: true,
          run: () => state.setDirection(direction),
        }))
      : []),
    state.past.length > 0 && { name: 'Undo', icon: 'undo', hint: keys('Z'), run: state.undo },
    state.future.length > 0 && { name: 'Redo', icon: 'redo', hint: keys('Shift Z'), run: state.redo },
    {
      name: 'Rename diagram',
      icon: 'edit',
      words: 'name title',
      run: () => {
        // The name is in the top bar, which zen mode hides.
        if (zen) flushSync(onZen)
        const field = document.querySelector<HTMLInputElement>('.name')
        field?.focus()
        field?.select()
      },
    },
    { name: 'Duplicate diagram', icon: 'copy', words: 'copy', run: () => void duplicateDiagram(id) },
    { name: 'Delete diagram', icon: 'remove', words: 'remove', run: () => void deleteDiagram(id) },
  )
  add(
    'Export',
    ...EXPORTS.filter((e) => e.always || !state.error).map((e) => ({
      name: e.label,
      icon: e.label.startsWith('Copy') ? ('copy' as const) : ('download' as const),
      words: 'save image picture',
      run: () => void runExport(e),
    })),
  )
  add(
    'View',
    { name: zen ? 'Leave zen mode' : 'Zen mode', icon: 'zen', hint: 'Z', words: 'toggle focus full screen distraction free hide show everything', run: onZen },
    zen && { name: 'Toggle controls', icon: 'eye', hint: 'H', words: 'show hide zen tools buttons', run: onControls },
    { name: 'Toggle inspector', icon: 'panel', hint: keys('I'), words: 'show hide open close right sidebar panel design code properties', run: () => onInspector(!inspectorOpen) },
    { name: 'Toggle sidebar', icon: 'sidebar', hint: keys('B'), words: 'show hide open close left diagrams list', run: () => onList(!listOpen) },
    { name: 'Fit diagram', icon: 'fit', words: 'zoom center', run: () => fit(true) },
  )
  add(
    'New diagram',
    { name: 'New diagram', icon: 'plus', words: 'create start gallery', run: onNew },
    ...[BLANK, ...TEMPLATES].map((t) => ({ name: `New ${t.name}`, icon: t.group, about: t.group, words: `create ${t.type}`, onSearch: true, run: () => void createDiagram(t) })),
  )
  return commands
}

/** Finds diagrams and runs anything the app can do, from the keyboard. */
export function CommandBar(props: CommandBarProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(0)
  const commands = useCommands(props)
  const search = typed.trim().toLowerCase()

  // Closing the dialog, however it goes away, gives the focus back to where it was.
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, search])

  const groups = new Map<string, { best: number; items: { command: Command; rank: number }[] }>()
  for (const command of commands) {
    const fits = search ? rank(command, search) : command.onSearch ? null : 0
    if (fits === null) continue
    const group = groups.get(command.group) ?? { best: fits, items: [] }
    group.best = Math.min(group.best, fits)
    group.items.push({ command, rank: fits })
    groups.set(command.group, group)
  }
  const shown = [...groups]
    .toSorted(([, a], [, b]) => a.best - b.best)
    .map(([name, { items }]) => ({ name, items: items.toSorted((a, b) => a.rank - b.rank).map((i) => i.command) }))
  const flat = shown.flatMap((g) => g.items)
  const current = flat[Math.min(active, flat.length - 1)]

  const run = (command: Command) => {
    // Closed first, so that the focus is back before a command moves it.
    dialog.current?.close()
    props.onClose()
    command.run()
  }
  const move = (to: number) => setActive((to + flat.length) % flat.length)

  return (
    <dialog
      ref={dialog}
      className="commands"
      aria-label="Commands"
      // Not `onClose`: browsers report that late, and would close a bar that was opened again right away.
      onCancel={(event) => {
        event.preventDefault()
        props.onClose()
      }}
      onClick={(event) => event.target === dialog.current && props.onClose()}
    >
      <label className="command-search">
        <Icon name="search" />
        <input
          type="text"
          role="combobox"
          aria-label="Search diagrams and commands"
          aria-expanded="true"
          aria-controls="command-list"
          aria-activedescendant={current?.id}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          placeholder="Search diagrams and commands"
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value)
            setActive(0)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !flat.length) return
            const at = current ? flat.indexOf(current) : 0
            if (event.key === 'ArrowDown') move(at + 1)
            else if (event.key === 'ArrowUp') move(at - 1)
            else if (event.key === 'Enter') run(current)
            else return
            event.preventDefault()
          }}
        />
        <kbd>Esc</kbd>
      </label>
      <div className="command-list" id="command-list" role="listbox" aria-label="Results" ref={list}>
        {shown.map(({ name, items }) => (
          <div key={name} role="group" aria-label={name}>
            <h3 role="presentation">{name}</h3>
            {items.map((command) => (
              <div
                key={command.id}
                id={command.id}
                className="command"
                role="option"
                aria-selected={command === current}
                onPointerMove={() => command !== current && setActive(flat.indexOf(command))}
                onClick={() => run(command)}
              >
                <Icon name={command.icon} />
                <span className="command-name">{command.name}</span>
                {command.about && <span className="command-about">{command.about}</span>}
                {command.hint && <kbd>{command.hint}</kbd>}
              </div>
            ))}
          </div>
        ))}
        {!flat.length && <p className="none">Nothing matches “{typed.trim()}”.</p>}
      </div>
    </dialog>
  )
}
