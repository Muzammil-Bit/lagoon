import { useLayoutEffect, useRef } from 'react'
import { Icon } from './Icon'

interface SearchFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
  /** The shortcut that leads here. */
  hint?: string
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void
}

export function SearchField({ label, value, onChange, autoFocus, hint, onKeyDown }: SearchFieldProps) {
  const field = useRef<HTMLInputElement>(null)
  // Without scrolling, because a menu is still being moved into place when it opens.
  useLayoutEffect(() => {
    if (autoFocus) field.current?.focus({ preventScroll: true })
  }, [autoFocus])

  return (
    <label className="search">
      <Icon name="search" />
      <input ref={field} type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />
      {hint && !value && <kbd>{hint}</kbd>}
    </label>
  )
}
