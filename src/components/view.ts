import { useEffect, useState } from 'react'
import { canAnimate } from '../model/motion'

/** Below this width the diagram list covers the page and the side panel goes under the canvas. */
export const NARROW = '(max-width: 900px)'

/** Whether a part of the page is open, remembered between visits. */
export function useOpen(name: string, atFirst: string) {
  const key = `lagoon-${name}`
  const [open, setOpen] = useState(() => {
    if (matchMedia(NARROW).matches) return false
    try {
      const saved = localStorage.getItem(key)
      if (saved) return saved === 'open'
    } catch {
      // Storage can be turned off. Then every visit starts the same.
    }
    return matchMedia(atFirst).matches
  })
  const change = (next: boolean) => {
    setOpen(next)
    if (matchMedia(NARROW).matches) return
    try {
      localStorage.setItem(key, next ? 'open' : 'closed')
    } catch {
      // See above.
    }
  }
  return [open, change] as const
}

/** Keeps something that closes on the page until it has slid away. As long as `slide-` in index.css. */
export function useLinger(open: boolean) {
  const [shown, setShown] = useState(open)
  // What is open when the page loads is simply there. It only slides once it has been closed.
  const [slides, setSlides] = useState(false)
  if (open && !shown) setShown(true)
  if (!open && !slides) setSlides(true)
  useEffect(() => {
    if (open) return
    const timer = setTimeout(() => setShown(false), canAnimate() ? 200 : 0)
    return () => clearTimeout(timer)
  }, [open])
  return { shown: shown || open, leaving: !open, motion: open ? (slides ? 'entering' : '') : 'leaving' }
}
