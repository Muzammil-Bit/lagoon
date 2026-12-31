import { ReactFlowProvider } from '@xyflow/react'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { Canvas } from './components/Canvas'
import { CommandBar } from './components/CommandBar'
import { DiagramList } from './components/DiagramList'
import { Gallery } from './components/Gallery'
import { Header } from './components/Header'
import { isMain } from './components/keys'
import { Messages } from './components/Messages'
import { Panel, type Tab } from './components/Panel'
import { SelectionBar } from './components/SelectionBar'
import { CanvasControls, Toolbar } from './components/Tools'
import { NARROW, useLinger, useOpen } from './components/view'
import { kindOf } from './mermaid/templates'
import { paperFor } from './mermaid/theme'
import { useLagoon } from './model/store'

const TOOL_KEYS: Record<string, string | null> = { v: null, r: 'rect', d: 'diam', o: 'stadium' }
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-10, 0],
  ArrowRight: [10, 0],
  ArrowUp: [0, -10],
  ArrowDown: [0, 10],
}

export function App() {
  const [listOpen, setListOpen] = useOpen('list', '(min-width: 901px)')
  const [panelOpen, setPanelOpen] = useOpen('panel', '(min-width: 1360px)')
  const [picked, setPicked] = useState<{ id: string; tab: Tab } | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [commanding, setCommanding] = useState(false)

  const paper = useLagoon((s) => s.scene && paperFor(s.scene.code))

  // Only a flowchart has much to design by hand, so other types start with their code.
  const id = useLagoon((s) => s.id)
  const usual = useLagoon((s): Tab => (kindOf(s.doc.code) === 'Flowchart' ? 'design' : 'code'))
  const tab = picked?.id === id ? picked.tab : usual
  const openTab = (next: Tab) => {
    setPicked({ id, tab: next })
    setPanelOpen(true)
  }
  const list = useLinger(listOpen)
  const panel = useLinger(panelOpen)
  const codeOpen = panelOpen && tab === 'code'

  const openCommands = () => {
    if (matchMedia(NARROW).matches) setListOpen(false)
    setCommanding(true)
  }

  // Heard before anything else, because it should also work while text is being typed.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isMain(event) || event.altKey) return
      const key = event.key.toLowerCase()
      // Some keyboards need Shift for a slash. In the code, it turns a line into a comment.
      if (key === '/' ? (event.target as Element).closest('.cm-editor') : event.shiftKey || (key !== 'k' && key !== 'b')) return
      event.preventDefault()
      event.stopPropagation()
      if (choosing) return
      if (key === '/') {
        // At once, so that what is typed next already lands in the field.
        flushSync(() => {
          setCommanding(false)
          setListOpen(true)
        })
        const search = document.querySelector<HTMLInputElement>('.list .search input')
        search?.focus({ preventScroll: true })
        search?.select()
        return
      }
      if (key === 'b') {
        if (!commanding) setListOpen(!listOpen)
        return
      }
      if (matchMedia(NARROW).matches) setListOpen(false)
      // From the state as it is now, so that pressing it twice quickly always works.
      setCommanding((open) => !open)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.closest('dialog')) return
      const state = useLagoon.getState()
      const key = event.key.toLowerCase()
      const field = target.matches('input, textarea')

      if ((event.metaKey || event.ctrlKey) && (key === 'z' || key === 'y')) {
        if (field) return // A name or label being typed has its own undo.
        event.preventDefault()
        if (key === 'y' || event.shiftKey) state.redo()
        else state.undo()
        return
      }
      if (field || target.isContentEditable || event.metaKey || event.ctrlKey || event.altKey) return

      const onButton = target.closest('button') !== null
      if (key === 'escape') {
        state.pickTool(null)
        state.select([])
      } else if (key === 'delete' || key === 'backspace') {
        event.preventDefault()
        state.remove(state.selected)
      } else if (key === 'enter' && !onButton && state.selected.length === 1) {
        event.preventDefault()
        state.edit(state.selected[0])
      } else if (event.key in ARROWS && !onButton && state.selected.length) {
        event.preventDefault()
        state.nudge(state.selected, ...ARROWS[event.key])
      } else if (key === 'n' && state.selected.length === 1 && state.flow?.nodes.some((n) => n.id === state.selected[0])) {
        event.preventDefault()
        state.addNext(state.selected[0])
      } else if (key === 'c') {
        if (codeOpen) setPanelOpen(false)
        else openTab('code')
      } else if (key === 'l') setListOpen(!listOpen)
      else if (key in TOOL_KEYS) state.pickTool(TOOL_KEYS[key])
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <ReactFlowProvider>
      <div className="app">
        {list.shown && <DiagramList leaving={list.leaving} motion={list.motion} onNew={() => setChoosing(true)} onCommands={openCommands} onClose={() => setListOpen(false)} />}
        <div className="main">
          <Header listOpen={listOpen} onOpenList={() => setListOpen(true)} onCommands={openCommands} panelOpen={panelOpen} onOpenPanel={openTab} />
          <div className="work">
            <main className="stage">
              <Toolbar codeOpen={codeOpen} onOpenCode={() => openTab('code')} />
              <div className={paper ? `area paper-${paper}` : 'area'}>
                <Canvas />
                {(!panelOpen || codeOpen) && <SelectionBar />}
                <CanvasControls />
                <Messages />
              </div>
            </main>
            {panel.shown && <Panel leaving={panel.leaving} motion={`${panel.motion} ${picked || panel.motion ? 'fades' : ''}`} tab={tab} onTab={openTab} onClose={() => setPanelOpen(false)} />}
          </div>
        </div>
        {commanding && (
          <CommandBar
            listOpen={listOpen}
            onList={setListOpen}
            tab={panelOpen ? tab : null}
            onTab={(next) => (next ? openTab(next) : setPanelOpen(false))}
            onNew={() => setChoosing(true)}
            onClose={() => setCommanding(false)}
          />
        )}
        {choosing && <Gallery onClose={() => setChoosing(false)} />}
      </div>
    </ReactFlowProvider>
  )
}
