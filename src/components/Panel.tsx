import { CodePanel } from './CodePanel'
import { DesignPanel } from './DesignPanel'
import { IconButton, TextButton } from './Icon'
import { keys } from './keys'

export type Tab = 'design' | 'code'

/** The side of the canvas: what is selected, or the code behind it all. */
export function Panel({ leaving, motion, tab, onTab, onClose }: { leaving: boolean; motion: string; tab: Tab; onTab: (tab: Tab) => void; onClose: () => void }) {
  return (
    <aside
      className={`panel ${motion}`}
      aria-label={tab === 'code' ? 'Code' : 'Design'}
      aria-hidden={leaving || undefined}
      inert={leaving}
    >
      <div className="panel-head">
        <TextButton icon="design" label="Design" aria-pressed={tab === 'design'} onClick={() => onTab('design')} />
        <TextButton icon="code" label="Code" aria-pressed={tab === 'code'} onClick={() => onTab('code')} />
        <IconButton icon="panel" label="Hide inspector" hint={keys('I')} onClick={onClose} />
      </div>
      {tab === 'code' ? <CodePanel /> : <DesignPanel onOpenCode={() => onTab('code')} />}
    </aside>
  )
}
