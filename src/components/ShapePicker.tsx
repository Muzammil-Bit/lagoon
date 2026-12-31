import { useEffect, useState } from 'react'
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

/** Every shape with its name, and a search. */
export function ShapePicker({ current, onPick }: PickerProps) {
  const drawn = useShapePictures()
  const [search, setSearch] = useState('')
  const words = search.trim().toLowerCase()
  const found = SHAPES.filter(({ id, name }) => `${name} ${id}`.toLowerCase().includes(words))

  return (
    <div className="shape-picker">
      {/* On a touch screen the keyboard would cover the shapes. */}
      <SearchField label="Search shapes" autoFocus={!matchMedia('(hover: none)').matches} value={search} onChange={setSearch} />
      <div className="shape-list">
        {found.map(({ id, name }) => (
          <button key={id} type="button" aria-label={name} aria-pressed={id === current} onClick={() => onPick(id)}>
            <span className="shape-picture" dangerouslySetInnerHTML={{ __html: drawn[id] ?? '' }} />
            <span className="shape-name">{name}</span>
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
