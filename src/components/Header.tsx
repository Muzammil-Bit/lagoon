import { kindOf } from '../mermaid/templates'
import { useLagoon } from '../model/store'
import { EXPORTS, runExport } from './exports'
import { Icon, IconButton, TextButton } from './Icon'
import { keys } from './keys'
import type { Tab } from './Panel'
import { Popup } from './Popup'

const REPOSITORY = 'https://github.com/Muzammil-Bit/lagoon'

const SAVE_TEXT = { saved: 'Saved', saving: 'Saving…', failed: 'Not saved' }

interface HeaderProps {
  leaving: boolean
  motion: string
  listOpen: boolean
  onOpenList: () => void
  onCommands: () => void
  panelOpen: boolean
  onOpenPanel: (tab: Tab) => void
}

export function Header({ leaving, motion, listOpen, onOpenList, onCommands, panelOpen, onOpenPanel }: HeaderProps) {
  const name = useLagoon((s) => s.name)
  const kind = useLagoon((s) => kindOf(s.doc.code))
  const save = useLagoon((s) => s.save)
  const broken = useLagoon((s) => s.error !== null)

  return (
    <header className={`header ${motion}`} aria-hidden={leaving || undefined} inert={leaving}>
      {!listOpen && <IconButton icon="sidebar" label="Diagrams" hint={keys('B')} onClick={onOpenList} />}
      {!listOpen && <IconButton icon="command" label="Commands" hint={keys('K')} onClick={onCommands} />}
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
      {!panelOpen && (
        <>
          <TextButton icon="design" label="Design" onClick={() => onOpenPanel('design')} />
          <TextButton icon="code" label="Code" onClick={() => onOpenPanel('code')} />
        </>
      )}
      <a className="icon-button star" href={REPOSITORY} target="_blank" rel="noreferrer" aria-label="Star Lagoon on GitHub" title="Star Lagoon on GitHub">
        <GitHubMark />
      </a>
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

/** Lucide has no brand icons, so this one is drawn here. */
function GitHubMark() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2" />
    </svg>
  )
}
