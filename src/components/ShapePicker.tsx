import { useEffect, useId, useRef, useState } from 'react'
import { drawDiagram } from '../mermaid/engine'
import type { Scheme } from '../mermaid/theme'
import { useLagoon } from '../model/store'
import { SearchField } from './SearchField'
import { shapeName, SHAPES } from './shapes'

const pictures = new Map<Scheme, Promise<Record<string, string>>>()

/** Lets Mermaid draw each shape once, so a picture always matches what it adds. */
function drawShapes(scheme: Scheme) {
  const made =
    pictures.get(scheme) ??
    Promise.all(
      SHAPES.map(async ({ id }) => [id, (await drawDiagram(`flowchart LR\n  a@{ shape: ${id}, label: " " }`, null, scheme)).svg] as const),
    ).then(Object.fromEntries<string>)
  pictures.set(scheme, made)
  return made
}

/** The ones most flowcharts need, for where there is no room for all of them. */
const COMMON = ['rect', 'rounded', 'stadium', 'diam', 'cyl', 'circle', 'hex', 'lean-r', 'doc', 'fr-rect', 'folder', 'brace']

function useShapePictures() {
  const scheme = useLagoon((s) => s.scheme)
  const [drawn, setDrawn] = useState<Record<string, string>>({})
  useEffect(() => void drawShapes(scheme).then(setDrawn), [scheme])
  return drawn
}

interface PickerProps {
  current?: string
  onPick: (shape: string) => void
}

/** As many as `.shape-list` in index.css has. */
const COLUMNS = 4

/** Every shape with its name, and a search. */
export function ShapePicker({ current, onPick }: PickerProps) {
  const drawn = useShapePictures()
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  /** The highlighted shape, which Enter picks. None until something is typed or an arrow is pressed. */
  const [active, setActive] = useState(-1)
  const words = search.trim().toLowerCase()
  const found = SHAPES.filter((s) => `${s.name} ${s.id}`.toLowerCase().includes(words))
  // The names that start with what was typed come first, and names come before Mermaid's own ids.
  const place = ({ name }: { name: string }) => (name.toLowerCase().startsWith(words) ? 0 : name.toLowerCase().includes(words) ? 1 : 2)
  if (words) found.sort((a, b) => place(a) - place(b))

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, words])

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing || !found.length) return
    const step = { ArrowDown: COLUMNS, ArrowUp: -COLUMNS, ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (active < 0 && event.key === 'ArrowDown') setActive(0)
    else if (active < 0) return
    else if (event.key === 'Enter') onPick(found[active].id)
    else if (step) setActive(active + step in found ? active + step : active)
    else return
    event.preventDefault()
  }

  return (
    <div className="shape-picker">
      <SearchField
        label="Search shapes"
        // On a touch screen the keyboard would cover the shapes.
        autoFocus={!matchMedia('(hover: none)').matches}
        role="combobox"
        aria-expanded="true"
        aria-controls={id}
        aria-activedescendant={active < 0 ? undefined : `${id}-${active}`}
        value={search}
        onChange={(text) => {
          setSearch(text)
          setActive(text.trim() ? 0 : -1)
        }}
        onKeyDown={onKeyDown}
      />
      <div className="shape-list" id={id} role="listbox" aria-label="Shapes" ref={list}>
        {found.map((shape, i) => (
          <button
            key={shape.id}
            id={`${id}-${i}`}
            type="button"
            role="option"
            aria-label={shape.name}
            aria-selected={i === active}
            aria-current={shape.id === current || undefined}
            onClick={() => onPick(shape.id)}
          >
            <span className="shape-picture" dangerouslySetInnerHTML={{ __html: drawn[shape.id] ?? '' }} />
            <span className="shape-name">{shape.name}</span>
          </button>
        ))}
        {!found.length && <p className="none">No shape matches “{search.trim()}”.</p>}
      </div>
    </div>
  )
}

/** The common shapes and the current one, as small pictures. */
export function ShapeRow({ current, onPick }: PickerProps) {
  const drawn = useShapePictures()
  const shown = current && !COMMON.includes(current) ? [current, ...COMMON.slice(0, -1)] : COMMON
  return (
    <div className="shape-row">
      {shown.map((id) => (
        <button key={id} type="button" title={shapeName(id)} aria-label={shapeName(id)} aria-pressed={id === current} onClick={() => onPick(id)}>
          <span className="shape-picture" dangerouslySetInnerHTML={{ __html: drawn[id] ?? '' }} />
        </button>
      ))}
    </div>
  )
}
