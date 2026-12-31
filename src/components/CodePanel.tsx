import { completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap } from '@codemirror/commands'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { Annotation, Compartment, EditorState } from '@codemirror/state'
import { drawSelection, EditorView, keymap } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { useEffect, useRef } from 'react'
import { useLagoon } from '../model/store'

const fromStore = Annotation.define<boolean>()

/** Mermaid's own editor support: colours, suggestions, explanations and mistakes, for every type. */
const loadMermaid = () => import('@mermaid-js/language-service-codemirror').then((m) => m.mermaid())
const language = new Compartment()

const extensions = [
  // No history here: the app's undo covers the code and the canvas together.
  keymap.of([...completionKeymap, ...defaultKeymap]),
  drawSelection(),
  EditorView.lineWrapping,
  language.of([]),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: tags.keyword, color: 'var(--keyword)' },
      { tag: [tags.operator, tags.comment, tags.punctuation], color: 'var(--ink-3)' },
      { tag: tags.string, color: 'var(--ok-ink)' },
    ]),
  ),
  EditorView.contentAttributes.of({ 'aria-label': 'Mermaid code' }),
  EditorView.updateListener.of((update) => {
    if (update.docChanged && !update.transactions.some((t) => t.annotation(fromStore)))
      useLagoon.getState().setCode(update.state.doc.toString())
  }),
]

export function CodePanel() {
  const host = useRef<HTMLDivElement>(null)
  const error = useLagoon((s) => s.error)

  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({ doc: useLagoon.getState().doc.code, extensions }),
    })
    let gone = false
    loadMermaid().then(
      (mermaid) => gone || view.dispatch({ effects: language.reconfigure(mermaid) }),
      (problem) => console.error('Could not load editor support', problem),
    )
    const reveal = () => {
      const { reveal, doc } = useLagoon.getState()
      if (!reveal || view.hasFocus || reveal.end > doc.code.length) return
      const from = reveal.start + /^\s*/.exec(doc.code.slice(reveal.start, reveal.end))![0].length
      const to = from + doc.code.slice(from, reveal.end).trimEnd().length
      view.dispatch({ selection: { anchor: from, head: Math.max(from, to) }, effects: EditorView.scrollIntoView(from, { y: 'center' }) })
    }
    const unsubscribe = useLagoon.subscribe((state, before) => {
      const next = state.doc.code
      const current = view.state.doc.toString()
      if (next !== current) {
        // Only the part that changed is replaced, so the cursor and the scroll position stay put.
        let start = 0
        while (start < next.length && next[start] === current[start]) start++
        let end = 0
        while (end < Math.min(next.length, current.length) - start && next.at(-1 - end) === current.at(-1 - end)) end++
        view.dispatch({
          changes: { from: start, to: current.length - end, insert: next.slice(start, next.length - end) },
          annotations: fromStore.of(true),
        })
      }
      if (state.reveal !== before.reveal) reveal()
    })
    reveal()
    return () => {
      gone = true
      unsubscribe()
      view.destroy()
    }
  }, [])

  return (
    <>
      <div className="editor" ref={host} />
      <p className={error ? 'message error' : 'message'} role="status">
        {error ?? 'Edits here update the canvas.'}
      </p>
    </>
  )
}
