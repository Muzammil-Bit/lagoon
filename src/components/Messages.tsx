import { useEffect } from 'react'
import { useLagoon } from '../model/store'

/** Reports what just happened. */
export function Messages() {
  const toast = useLagoon((s) => s.toast)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => useLagoon.getState().say(null), toast.action ? 8000 : 4000)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <div role="status" className="toast-area">
      {toast && (
        <div className="toast popover">
          <span>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                toast.action?.run()
                useLagoon.getState().say(null)
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
