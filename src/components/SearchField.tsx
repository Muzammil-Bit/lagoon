import { Icon } from './Icon'

interface SearchFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
}

export function SearchField({ label, value, onChange, autoFocus }: SearchFieldProps) {
  return (
    <label className="search">
      <Icon name="search" />
      <input type="search" aria-label={label} placeholder={label} autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
