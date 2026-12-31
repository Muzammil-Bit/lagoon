import { useEffect, useRef, useState } from 'react'
import { groupOf, kindOf } from '../mermaid/templates'
import { deleteDiagram, duplicateDiagram, openDiagram, renameDiagram, watchDiagrams, type SavedDiagram } from '../model/library'
import { useLagoon } from '../model/store'
import { SearchField } from './SearchField'
import { NARROW } from './view'
import { Icon, IconButton } from './Icon'
import { keys } from './keys'
import { Popup } from './Popup'

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' })
const date = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' })

function ago(time: number): string {
  const minutes = Math.round((time - Date.now()) / 60_000)
  if (minutes > -1) return 'now'
  if (minutes > -60) return relative.format(minutes, 'minute')
  if (minutes > -60 * 24) return relative.format(Math.round(minutes / 60), 'hour')
  if (minutes > -60 * 24 * 7) return relative.format(Math.round(minutes / 60 / 24), 'day')
  return date.format(time)
}

function Row({ diagram, current, onOpen }: { diagram: SavedDiagram; current: boolean; onOpen: () => void }) {
  const [renaming, setRenaming] = useState(false)
  const cancelled = useRef(false)
  const { id, doc, updatedAt } = diagram
  const name = diagram.name || 'Untitled'

  if (renaming)
    return (
      <li className="row">
        <input
          className="row-name"
          aria-label="New name"
          defaultValue={diagram.name}
          autoFocus
          onFocus={(event) => event.target.select()}
          onBlur={(event) => {
            const next = event.target.value.trim()
            if (!cancelled.current && next && next !== diagram.name) void renameDiagram(id, next)
            cancelled.current = false
            setRenaming(false)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') cancelled.current = true
            if (event.key === 'Escape' || event.key === 'Enter') event.currentTarget.blur()
          }}
        />
      </li>
    )

  return (
    <li className={current ? 'row current' : 'row'}>
      <button type="button" className="row-open" aria-current={current || undefined} onClick={onOpen} onDoubleClick={() => setRenaming(true)}>
        <Icon name={groupOf(doc.code)} />
        <span className="row-text">
          <span className="row-title">{name}</span>
          <span className="row-about">
            {kindOf(doc.code)}, {ago(updatedAt)}
          </span>
        </span>
      </button>
      <Popup className="end" button={(props) => <IconButton icon="more" label={`Options for ${name}`} {...props} />}>
        {(close) => (
          <div className="menu">
            {(
              [
                ['Rename', () => setRenaming(true)],
                ['Duplicate', () => void duplicateDiagram(id)],
                ['Delete', () => void deleteDiagram(id)],
              ] as const
            ).map(([label, run]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  close()
                  run()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </Popup>
    </li>
  )
}

export function DiagramList({ leaving, motion, onNew, onCommands, onClose }: { leaving: boolean; motion: string; onNew: () => void; onCommands: () => void; onClose: () => void }) {
  const [diagrams, setDiagrams] = useState<SavedDiagram[]>([])
  const [search, setSearch] = useState('')
  const current = useLagoon((s) => s.id)
  useEffect(() => watchDiagrams(setDiagrams), [])

  const words = search.trim().toLowerCase()
  const found = diagrams.filter((d) => `${d.name || 'Untitled'} ${kindOf(d.doc.code)}`.toLowerCase().includes(words))
  const open = (id: string) => {
    void openDiagram(id)
    if (matchMedia(NARROW).matches) onClose()
  }

  return (
    <nav className={`list ${motion}`} aria-label="Diagrams" aria-hidden={leaving || undefined} inert={leaving}>
      <div className="list-head">
        <img src="/favicon.svg" alt="" width="24" height="24" />
        <span className="brand">Lagoon</span>
        <IconButton icon="sidebar" label="Hide diagrams" hint={keys('B')} onClick={onClose} />
      </div>
      <button type="button" className="box new" onClick={onNew}>
        <Icon name="plus" />
        New diagram
      </button>
      <SearchField
        label="Search diagrams"
        hint={keys('/')}
        value={search}
        onChange={setSearch}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter' && words && found.length) {
            open(found[0].id)
            setSearch('')
            event.currentTarget.blur()
          } else if (event.key === 'Escape') {
            if (search) setSearch('')
            else event.currentTarget.blur()
          } else return
          event.preventDefault()
        }}
      />
      <h2>Diagrams</h2>
      <ul>
        {found.map((d) => (
          <Row
            key={d.id}
            diagram={d}
            current={d.id === current}
            onOpen={() => open(d.id)}
          />
        ))}
        {words && !found.length && <li className="none">No diagram matches “{search.trim()}”.</li>}
      </ul>
      <button type="button" className="ghost command-hint" onClick={onCommands}>
        Commands
        <kbd>{keys('K')}</kbd>
      </button>
    </nav>
  )
}
