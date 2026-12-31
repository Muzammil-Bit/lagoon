import { useEffect, useRef, useState } from 'react'
import { drawPreview } from '../mermaid/engine'
import { GROUPS, TEMPLATES, type Group, type Template } from '../mermaid/templates'
import { BLANK, createDiagram } from '../model/library'
import { useLagoon } from '../model/store'
import { Icon, IconButton } from './Icon'
import { SearchField } from './SearchField'

const drawn = new Map<string, string>()

/** Every type of diagram Mermaid draws, each with a small example to start from. */
export function Gallery({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const scheme = useLagoon((s) => s.scheme)
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState<Group | null>(null)
  const [, setReady] = useState(0)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  useEffect(() => {
    let stopped = false
    void (async () => {
      for (const { code } of TEMPLATES) {
        if (stopped) return
        const key = scheme + code
        if (drawn.has(key)) continue
        drawn.set(key, await drawPreview(code, scheme).catch(() => ''))
        setReady((n) => n + 1)
      }
    })()
    return () => {
      stopped = true
    }
  }, [scheme])

  const start = (template: Template) => {
    onClose()
    void createDiagram(template)
  }
  const words = search.trim().toLowerCase()
  const matches = (t: Template) => !words || `${t.name} ${t.group} ${t.type}`.toLowerCase().includes(words)

  return (
    <dialog
      ref={dialog}
      className="gallery"
      aria-label="New diagram"
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()}
    >
      <div className="gallery-inner">
        <div className="gallery-head">
          <h2>New diagram</h2>
          <SearchField
            label="Search types"
            autoFocus
            value={search}
            onChange={(text) => {
              setSearch(text)
              setOnly(null)
            }}
          />
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>
        <div className="gallery-tabs">
          {[null, ...GROUPS].map((group) => (
            <button key={group} type="button" className="ghost" aria-pressed={group === only} onClick={() => setOnly(group)}>
              {group && <Icon name={group} />}
              {group ?? 'All types'}
            </button>
          ))}
        </div>
        <div className="gallery-body" key={only}>
          {GROUPS.map((group) => {
            const found = TEMPLATES.filter((t) => t.group === group && matches(t) && (!only || only === group))
            if (!found.length) return null
            return (
              <section key={group}>
                <h3>{group}</h3>
                <div className="cards">
                  {group === 'Flows' && !words && (
                    <button type="button" className="card" onClick={() => start(BLANK)}>
                      <span className="picture">
                        <Icon name="plus" />
                      </span>
                      Blank flowchart
                    </button>
                  )}
                  {found.map((t) => (
                    <button key={t.type} type="button" className="card" onClick={() => start(t)}>
                      <span className="picture" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawn.get(scheme + t.code) ?? '' }} />
                      {t.name}
                    </button>
                  ))}
                </div>
              </section>
            )
          })}
          {!TEMPLATES.some(matches) && <p className="none">No type matches “{search.trim()}”.</p>}
        </div>
      </div>
    </dialog>
  )
}
