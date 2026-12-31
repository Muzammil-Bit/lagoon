import {
  AlignHorizontalDistributeCenter, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Boxes, CalendarDays, ChartPie, ChevronRight, CirclePlus,
  CodeXml, Command, Copy, Download, Ellipsis, Eye, EyeOff, Focus, Group, Lightbulb, Maximize, Minus, MousePointer2, Palette, PanelLeft, PanelRight, Pencil, Plus, Redo2, Search, Shapes,
  SlidersHorizontal, Spline, Trash2, TriangleAlert, Undo2, Ungroup, Workflow, X, type LucideIcon,
} from 'lucide-react'

const ICONS = {
  sidebar: PanelLeft, panel: PanelRight, undo: Undo2, redo: Redo2, code: CodeXml, design: SlidersHorizontal, select: MousePointer2, shapes: Shapes,
  tidy: AlignHorizontalDistributeCenter, LR: ArrowRight, RL: ArrowLeft, TB: ArrowDown, BT: ArrowUp, colour: Palette, line: Spline, group: Group,
  ungroup: Ungroup, edit: Pencil, remove: Trash2, more: Ellipsis, plus: Plus, minus: Minus, close: X, search: Search, copy: Copy, command: Command, download: Download, fit: Maximize,
  zen: Focus, eye: Eye, hide: EyeOff, next: CirclePlus, right: ChevronRight, warning: TriangleAlert,
  Flows: Workflow, Software: Boxes, Planning: CalendarDays, Charts: ChartPie, Ideas: Lightbulb,
} satisfies Record<string, LucideIcon>

/** Flowchart shapes, drawn as themselves. */
const SHAPES = {
  rect: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z',
  diam: 'm12 3 9 9-9 9-9-9z',
  stadium: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7Z',
}

export type IconName = keyof typeof ICONS | keyof typeof SHAPES

export function Icon({ name }: { name: IconName }) {
  if (name in SHAPES)
    return (
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d={SHAPES[name as keyof typeof SHAPES]} />
      </svg>
    )
  const Drawn = ICONS[name as keyof typeof ICONS]
  return <Drawn className="icon" aria-hidden="true" />
}

interface IconButtonProps extends React.ComponentProps<'button'> {
  icon: IconName
  label: string
  hint?: string
}

export function IconButton({ icon, label, hint, ...props }: IconButtonProps) {
  return (
    <button type="button" className="icon-button" aria-label={label} title={hint ? `${label} (${hint})` : label} {...props}>
      <Icon name={icon} />
    </button>
  )
}

/** A button with its name written next to the icon. */
export function TextButton({ icon, label, hint, className = '', ...props }: IconButtonProps) {
  return (
    <button type="button" className={`ghost ${className}`} aria-label={label} title={hint ? `${label} (${hint})` : label} {...props}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  )
}
