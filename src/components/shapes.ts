import { SHAPE_GROUPS } from '@mermaid-js/shared/parser/flow'

const NAMES: Record<string, string> = {
  rect: 'Step', rounded: 'Rounded step', stadium: 'Start or end', 'fr-rect': 'Subprocess', cyl: 'Database', circle: 'Circle', diam: 'Decision',
  hex: 'Preparation', 'lean-r': 'Input', 'lean-l': 'Output', 'trap-b': 'Manual step', 'trap-t': 'Manual operation', 'dbl-circ': 'Double circle',
  'notch-rect': 'Card', 'lin-rect': 'Lined step', 'sm-circ': 'Small start', 'fr-circ': 'Stop', fork: 'Fork or join', hourglass: 'Collate',
  brace: 'Comment', bolt: 'Connection', doc: 'Document', delay: 'Delay', 'h-cyl': 'Queue', 'lin-cyl': 'Disk', 'curv-trap': 'Display',
  'div-rect': 'Divided step', tri: 'Extract', 'win-pane': 'Internal storage', 'f-circ': 'Junction', 'notch-pent': 'Loop limit', 'flip-tri': 'Manual file',
  'sl-rect': 'Manual input', docs: 'Documents', 'st-rect': 'Steps', 'bow-rect': 'Stored data', 'cross-circ': 'Summary', 'tag-doc': 'Tagged document',
  'tag-rect': 'Tagged step', flag: 'Paper tape', odd: 'Flag', 'lin-doc': 'Lined document', datastore: 'Data store', folder: 'Folder',
}

export const SHAPES: { id: string; name: string }[] = SHAPE_GROUPS.map(([id, ...names]) => ({
  id,
  name: NAMES[id] ?? [...names, id].toSorted((a, b) => b.length - a.length)[0].replaceAll('-', ' '),
}))

export const shapeName = (shape: string) => SHAPES.find((s) => s.id === shape)?.name ?? 'Shape'
