import { useLayoutEffect, useRef } from 'react'
import { Icon } from './Icon'

interface SearchFieldProps extends Omit<React.ComponentProps<'input'>, 'value' | 'onChange'> {
  label: string
  value: string
  onChange: (value: string) => void
  /** The shortcut that leads here. */
  hint?: string
}

export function SearchField({ label, value, onChange, autoFocus, hint, ...rest }: SearchFieldProps) {
  const field = useRef<HTMLInputElement>(null)
  // Without scrolling, because a menu is still being moved into place when it opens.
  useLayoutEffect(() => {
    if (autoFocus) field.current?.focus({ preventScroll: true })
  }, [autoFocus])

  return (
    <label className="search">
      <Icon name="search" />
      <input ref={field} type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      {hint && !value && <kbd>{hint}</kbd>}
    </label>
  )
}
