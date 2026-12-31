import type { FlowLine, Head, LineStyle } from '../mermaid/flow-edit'
import { useLagoon } from '../model/store'
import { COLOURS } from './colours'

const STYLES: [LineStyle, string, string][] = [
  ['normal', 'Solid line', ''],
  ['dotted', 'Dotted line', '2 4'],
  ['thick', 'Thick line', ''],
]
const HEADS: [Head, Head, string, string][] = [
  ['open', 'point', 'Arrow', 'M4 12h15M15 8l4 4-4 4'],
  ['open', 'open', 'No arrow', 'M4 12h16'],
  ['point', 'point', 'Arrow at both ends', 'M5 12h14M15 8l4 4-4 4M9 8l-4 4 4 4'],
  ['open', 'circle', 'Circle end', 'M4 12h10M14 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
  ['open', 'cross', 'Cross end', 'M4 12h13M14 9l6 6M20 9l-6 6'],
]

export function Swatches({ ids, onPick }: { ids: string[]; onPick?: () => void }) {
  return (
    <div className="swatches">
      {Object.entries({ 'No colour': null, ...COLOURS }).map(([name, colours]) => (
        <button
          key={name}
          type="button"
          title={name}
          aria-label={name}
          className={colours ? undefined : 'no-colour'}
          style={colours ? { background: colours.fill, borderColor: colours.stroke } : undefined}
          onClick={() => {
            onPick?.()
            useLagoon.getState().setColours(ids, colours)
          }}
        />
      ))}
    </div>
  )
}

export function LineStyles({ line }: { line: FlowLine }) {
  const { setLine } = useLagoon.getState()
  return (
    <div className="segments">
      {STYLES.map(([style, name, dash]) => (
        <button key={style} type="button" title={name} aria-label={name} aria-pressed={line.style === style} onClick={() => setLine(line.id, { style })}>
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 12h18" strokeDasharray={dash} strokeWidth={style === 'thick' ? 3.4 : undefined} />
          </svg>
        </button>
      ))}
    </div>
  )
}

export function LineEnds({ line }: { line: FlowLine }) {
  const { setLine } = useLagoon.getState()
  return (
    <div className="segments">
      {HEADS.map(([start, end, name, path]) => (
        <button
          key={name}
          type="button"
          title={name}
          aria-label={name}
          aria-pressed={line.end === end && (line.start === 'open') === (start === 'open')}
          onClick={() => setLine(line.id, { start, end })}
        >
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d={path} />
          </svg>
        </button>
      ))}
    </div>
  )
}
