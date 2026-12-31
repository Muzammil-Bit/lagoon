import { kindOf } from '../mermaid/templates'
import { useLagoon } from '../model/store'
import { EXPORTS, runExport } from './exports'
import { Icon, IconButton, TextButton } from './Icon'
import { keys } from './keys'
import type { Tab } from './Panel'
import { Popup } from './Popup'

const SAVE_TEXT = { saved: 'Saved', saving: 'Saving…', failed: 'Not saved' }

interface HeaderProps {
  listOpen: boolean
  onOpenList: () => void
  onSearch: () => void
  panelOpen: boolean
  onOpenPanel: (tab: Tab) => void
}

export function Header({ listOpen, onOpenList, onSearch, panelOpen, onOpenPanel }: HeaderProps) {
  const name = useLagoon((s) => s.name)
  const kind = useLagoon((s) => kindOf(s.doc.code))
  const save = useLagoon((s) => s.save)
  const canUndo = useLagoon((s) => s.past.length > 0)
  const canRedo = useLagoon((s) => s.future.length > 0)
  const broken = useLagoon((s) => s.error !== null)

  return (
    <header className="header">
      {!listOpen && <IconButton icon="sidebar" label="Diagrams" hint={keys('B')} onClick={onOpenList} />}
      {!listOpen && <IconButton icon="search" label="Search and commands" hint={keys('K')} onClick={onSearch} />}
      {kind !== name && (
        <span className="kind">
          {kind}
          <Icon name="right" />
        </span>
      )}
      <input
        className="name"
        aria-label="Diagram name"
        value={name}
        placeholder="Untitled"
        onChange={(event) => useLagoon.getState().rename(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      />
      <span className={`save ${save}`} role="status">
        {SAVE_TEXT[save]}
      </span>
      <IconButton icon="undo" label="Undo" disabled={!canUndo} onClick={() => useLagoon.getState().undo()} />
      <IconButton icon="redo" label="Redo" disabled={!canRedo} onClick={() => useLagoon.getState().redo()} />
      {!panelOpen && (
        <>
          <span className="divider" />
          <TextButton icon="design" label="Design" onClick={() => onOpenPanel('design')} />
          <TextButton icon="code" label="Code" hint="C" onClick={() => onOpenPanel('code')} />
        </>
      )}
      <Popup
        className="end export"
        button={(button) => (
          <button type="button" className="primary" {...button}>
            Export
          </button>
        )}
      >
        {(close) => (
          <div className="menu">
            {EXPORTS.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={broken && !item.always}
                onClick={() => {
                  close()
                  void runExport(item)
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </Popup>
    </header>
  )
}
