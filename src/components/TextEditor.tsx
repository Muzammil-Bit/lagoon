import { useLayoutEffect, useRef } from 'react'
import { useLagoon, type Editing } from '../model/store'

/** Types over the text of a drawing. Enter keeps the text, Shift Enter adds a line, Escape cancels. */
export function TextEditor({ editing }: { editing: Editing }) {
  const field = useRef<HTMLTextAreaElement>(null)

  // Before the browser handles the next key, so fast typing never loses its first letters.
  useLayoutEffect(() => {
    field.current?.focus({ preventScroll: true })
    field.current?.select()
  }, [])

  const finish = (keep: boolean) => {
    const state = useLagoon.getState()
    if (state.editing !== editing) return
    if (keep) state.finishTyping(field.current!.value)
    else state.startTyping(null)
  }

  return (
    <textarea
      ref={field}
      className="text-editor nodrag nopan nowheel"
      style={{ left: editing.x, top: editing.y, minWidth: editing.width }}
      aria-label={editing.label}
      defaultValue={editing.text}
      rows={editing.text.split('\n').length}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
          event.preventDefault()
          finish(event.key === 'Enter')
        }
      }}
    />
  )
}
