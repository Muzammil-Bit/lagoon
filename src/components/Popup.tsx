import { useEffect, useRef, useState, type ReactNode } from 'react'

interface PopupProps {
  className?: string
  /** The button that opens it. Spread `props` on it. */
  button: (props: { 'aria-expanded': boolean; onClick: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
}

/** Near an edge a panel moves sideways, or opens on the other side of its button, to stay whole. */
function keepWhole(panel: HTMLElement | null) {
  const button = panel?.parentElement
  if (!panel || !button) return undefined
  const area = (panel.closest('.stage') ?? document.documentElement).getBoundingClientRect()
  const flip = !button.classList.contains('up') && panel.getBoundingClientRect().bottom > area.bottom - 8
  if (flip) button.classList.add('up')
  // From where it is by itself, because React can run this more than once.
  panel.style.translate = ''
  const { left, width } = panel.getBoundingClientRect()
  panel.style.translate = `${Math.max(area.left + 8, Math.min(left, area.right - 8 - width)) - left}px`
  return () => {
    if (flip) button.classList.remove('up')
  }
}

/** A button with a panel beside it, which closes on Escape and on a press anywhere else. */
export function Popup({ className = '', button, children }: PopupProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const close = () => setOpen(false)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Element)) setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [open])

  return (
    <div
      className={`popup ${className}`}
      ref={root}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        event.stopPropagation()
        event.nativeEvent.stopImmediatePropagation()
        close()
        root.current?.querySelector('button')?.focus()
      }}
    >
      {button({ 'aria-expanded': open, onClick: () => setOpen(!open) })}
      {open && <div className="popover panel-popup" ref={keepWhole}>{children(close)}</div>}
    </div>
  )
}
