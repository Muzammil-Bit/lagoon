import type { AstNode, Range } from '@mermaid-js/core/parser-kit'
import { flowchart } from '@mermaid-js/diagram-flowchart'
import {
  SHAPE_GROUPS,
  type FlowChainStmt,
  type FlowEdge,
  type FlowNodeStmt,
  type FlowSimpleStmt,
  type FlowLabelNode,
} from '@mermaid-js/shared/parser/flow'

/*
 * Edits a flowchart by changing only the part of its code that has to change, so comments, styles,
 * subgraphs and spacing stay as the author wrote them. Every function takes code and returns code.
 */

export type LineStyle = 'normal' | 'thick' | 'dotted' | 'invisible'
export type Head = 'open' | 'point' | 'circle' | 'cross'
export type FlowDirection = 'LR' | 'RL' | 'TB' | 'BT'

export interface FlowNode {
  id: string
  text: string
  /** Mermaid's short name for the shape, such as `rect` or `diam`. */
  shape: string
}
export interface FlowLine {
  id: string
  source: string
  target: string
  text: string
  style: LineStyle
  start: Head
  end: Head
}
export interface Flow {
  direction: FlowDirection
  nodes: FlowNode[]
  lines: FlowLine[]
  groups: { id: string; title: string; members: string[] }[]
}

/** Shapes with their own brackets. The rest are written as `id@{ shape: name }`. */
const BRACKETS: Record<string, [string, string]> = {
  rect: ['[', ']'],
  rounded: ['(', ')'],
  stadium: ['([', '])'],
  'fr-rect': ['[[', ']]'],
  cyl: ['[(', ')]'],
  circle: ['((', '))'],
  'dbl-circ': ['(((', ')))'],
  diam: ['{', '}'],
  hex: ['{{', '}}'],
  'lean-r': ['[/', '/]'],
  'lean-l': ['[\\', '\\]'],
  'trap-b': ['[/', '\\]'],
  'trap-t': ['[\\', '/]'],
  odd: ['>', ']'],
}
const MODEL_NAMES: Record<string, string> = {
  square: 'rect',
  round: 'rounded',
  subroutine: 'fr-rect',
  doublecircle: 'dbl-circ',
  lean_right: 'lean-r',
  lean_left: 'lean-l',
  trapezoid: 'trap-b',
  inv_trapezoid: 'trap-t',
}
const shapeName = (type: string | undefined): string => {
  if (!type) return 'rect'
  return MODEL_NAMES[type] ?? SHAPE_GROUPS.find((names) => (names as readonly string[]).includes(type))?.[0] ?? type
}

const PLAIN = /^[\p{L}\p{N}][\p{L}\p{N} ?!.,'-]*$/u
const KEYWORD = /\b(end|graph|subgraph|flowchart|click|href|call|style|linkStyle|class|classDef|default|direction)\b/i

export function writeText(text: string, always = false): string {
  // Mermaid refuses empty quotes in brackets, and shows the id for them elsewhere. A space is a blank shape.
  if (!text) return '" "'
  if (!always && PLAIN.test(text) && !KEYWORD.test(text)) return text
  const safe = text.replace(/[#&"<>`\\$]/g, (c) => `#${c.charCodeAt(0)};`).replace(/\n/g, '<br/>')
  return `"${safe}"`
}

const ENTITIES: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', nbsp: ' ' }
export function readText(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&(?:#(\d+)|(\w+));/g, (whole, number: string, name: string) =>
      number ? String.fromCodePoint(Number(number)) : (ENTITIES[name] ?? whole),
    )
    .trim()
}

interface Chain {
  stmt: FlowChainStmt
  mentions: FlowNodeStmt[]
  edges: FlowEdge[]
  /** The subgraph it is written in. */
  group: string | null
}
interface Subgraph extends AstNode<'Subgraph'> {
  name: string
  title?: FlowLabelNode
}

function read(code: string) {
  const result = flowchart.parse(code, { config: {} } as Parameters<typeof flowchart.parse>[1])
  const chains: Chain[] = []
  const simple: FlowSimpleStmt[] = []
  const groups: Subgraph[] = []
  let header: AstNode | null = null
  const walk = (nodes: readonly AstNode[], group: string | null) => {
    for (const node of nodes) {
      if (node.type === 'Header') header = node
      else if (node.type === 'Chain') {
        const children = (node as FlowChainStmt).children
        chains.push({
          stmt: node as FlowChainStmt,
          mentions: children.filter((c): c is FlowNodeStmt => c.type === 'Node'),
          edges: children.filter((c): c is FlowEdge => c.type === 'Edge'),
          group,
        })
      } else if (node.type === 'Subgraph') {
        groups.push(node as Subgraph)
        walk(node.children ?? [], (node as Subgraph).name)
      } else simple.push(node as FlowSimpleStmt)
    }
  }
  walk(result.ast.children as readonly AstNode[], null)
  return {
    code,
    model: result.model,
    failed: result.diagnostics.some((d) => d.severity === 'error'),
    header: header as AstNode | null,
    chains,
    simple,
    groups,
  }
}
type Source = ReturnType<typeof read>

/** What a flowchart holds, or nothing when the code is not a flowchart that parses. */
export function readFlow(code: string): Flow | null {
  const body = code
    .replace(/^\s*---\r?\n[\s\S]*?\n---/, '')
    .replace(/^\s*%%.*$/gm, '')
    .trim()
  if (!/^(flowchart|graph)(-elk)?\b/.test(body)) return null
  const source = read(code)
  if (source.failed) return null
  const { model } = source
  const groupIds = new Set(model.subgraphs.map((g) => g.id))
  return {
    direction: model.direction as FlowDirection,
    nodes: model.vertices
      .filter((v) => !groupIds.has(v.id))
      .map((v) => ({ id: v.id, text: readText(v.text), shape: shapeName(v.type) })),
    lines: model.edges.map((e) => {
      const kind = /(point|circle|cross)$/.exec(e.type)?.[1] as Head | undefined
      return {
        id: e.id,
        source: e.start,
        target: e.end,
        text: readText(e.text),
        style: e.stroke as LineStyle,
        start: e.type.startsWith('double') ? (kind ?? 'open') : 'open',
        end: kind ?? 'open',
      }
    }),
    groups: model.subgraphs.map((g) => ({ id: g.id, title: readText(g.title), members: g.nodes })),
  }
}

type Patch = Range & { text: string }

function patch(code: string, patches: Patch[]): string {
  let out = code
  for (const p of [...patches].sort((a, b) => b.start - a.start || b.end - a.end))
    out = out.slice(0, p.start) + p.text + out.slice(p.end)
  return out
}

const slice = (code: string, { start, end }: Range) => code.slice(start, end)
const indentAt = (code: string, at: number) => /^[ \t]*/.exec(code.slice(code.lastIndexOf('\n', at - 1) + 1))![0]

/** A range grown to its whole line when nothing else is on the line, so removing it leaves no gap. */
function wholeLine(code: string, { start, end }: Range): Range {
  const from = code.lastIndexOf('\n', start - 1) + 1
  const next = code.indexOf('\n', end)
  const to = next < 0 ? code.length : next
  if (code.slice(from, start).trim() || /[^\s;]/.test(code.slice(end, to))) return { start, end }
  return next < 0 ? { start: Math.max(0, from - 1), end: to } : { start: from, end: to + 1 }
}

/** Adds statements at the end of the diagram, or of a subgraph. */
function append(source: Source, statements: string[], group: string | null = null): Patch {
  const { code } = source
  const graph = group === null ? undefined : source.groups.find((g) => g.name === group)
  if (graph) {
    const end = code.lastIndexOf('end', graph.range.end)
    const line = code.lastIndexOf('\n', end - 1) + 1
    const indent = indentAt(code, end)
    if (!code.slice(line, end).trim())
      return { start: line, end: line, text: statements.map((s) => `${indent}  ${s}\n`).join('') }
    return { start: end, end, text: `\n${statements.map((s) => `${indent}  ${s}\n`).join('')}${indent}` }
  }
  const at = code.trimEnd().length
  const indent = source.chains.length ? indentAt(code, source.chains.at(-1)!.stmt.range.start) : '  '
  const top = source.chains.at(-1)?.group == null ? indent : '  '
  return { start: at, end: code.length, text: statements.map((s) => `\n${top}${s}`).join('') + '\n' }
}

const freshId = (source: Source, prefix: string) => {
  const used = new Set([...source.model.vertices.map((v) => v.id), ...source.model.subgraphs.map((g) => g.id), ...source.model.edges.map((e) => e.id)])
  let i = 1
  while (used.has(prefix + i)) i++
  return prefix + i
}

const writeNode = (id: string, shape: string, text: string) => {
  const wrap = BRACKETS[shape]
  return wrap ? `${id}${wrap[0]}${writeText(text)}${wrap[1]}` : `${id}@{ shape: ${shape}, label: ${writeText(text, true)} }`
}

export function addNode(code: string, options: { shape: string; text: string; from?: string; group?: string | null }) {
  const source = read(code)
  const prefix = options.shape === 'diam' ? 'choice' : options.shape === 'stadium' ? 'point' : options.shape === 'cyl' ? 'data' : 'step'
  const id = freshId(source, prefix)
  const patches = [append(source, [writeNode(id, options.shape, options.text)], options.group)]
  const added = patch(code, patches)
  return { id, code: options.from ? connect(added, options.from, id) : added }
}

export function connect(code: string, from: string, to: string): string {
  return patch(code, [append(read(code), [`${from} --> ${to}`])])
}

const LABEL = /(\blabel\s*:\s*)("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,}\n]*[^,}\s])/
const SHAPE = /(\bshape\s*:\s*)("[^"]*"|'[^']*'|[\w-]+)/

const mentionsOf = (source: Source, id: string) => source.chains.flatMap((c) => c.mentions).filter((m) => m.name === id)

export function setNodeText(code: string, id: string, text: string): string {
  const source = read(code)
  const mentions = mentionsOf(source, id)
  if (!mentions.length) return code
  for (const m of mentions.toReversed()) {
    if (m.dataRange) {
      const data = slice(code, m.dataRange)
      const found = LABEL.exec(data)
      if (found) {
        const start = m.dataRange.start + found.index + found[1].length
        return patch(code, [{ start, end: start + found[2].length, text: writeText(text, true) }])
      }
    }
    if (m.label) return patch(code, [{ ...m.label.range, text: writeText(text) }])
  }
  const withData = mentions.find((m) => m.dataRange)
  if (withData?.dataRange) {
    const at = withData.dataRange.start + 2
    const rest = slice(code, withData.dataRange).slice(2, -1).trim()
    return patch(code, [{ start: at, end: at, text: ` label: ${writeText(text, true)}${rest ? ',' : ''}` }])
  }
  const at = mentions[0].nameRange.end
  return patch(code, [{ start: at, end: at, text: `[${writeText(text)}]` }])
}

export function setNodeShape(code: string, id: string, shape: string): string {
  const source = read(code)
  const mentions = mentionsOf(source, id)
  if (!mentions.length) return code
  for (const m of mentions.toReversed()) {
    const found = m.dataRange && SHAPE.exec(slice(code, m.dataRange))
    if (found) {
      const start = m.dataRange!.start + found.index + found[1].length
      return patch(code, [{ start, end: start + found[2].length, text: shape }])
    }
  }
  const wrap = BRACKETS[shape]
  const labelled = mentions.findLast((m) => m.label && m.shape)
  if (wrap && labelled) {
    const old = BRACKETS[shapeName(labelled.shape)]
    const start = labelled.nameRange.end
    const close = labelled.label!.range.end
    if (old && code.startsWith(old[0], start) && code.startsWith(old[1], close)) {
      const label = slice(code, labelled.label!.range)
      return patch(code, [{ start, end: close + old[1].length, text: wrap[0] + label + wrap[1] }])
    }
  }
  if (wrap && !mentions.some((m) => m.label || m.dataRange)) {
    const at = mentions[0].nameRange.end
    return patch(code, [{ start: at, end: at, text: wrap[0] + writeText(id) + wrap[1] }])
  }
  return patch(code, [append(source, [`${id}@{ shape: ${shape} }`])])
}

/** `linkStyle 0,2 …` counts lines, so removing or moving lines has to renumber it. */
function renumber(source: Source, removed: Set<number>): Patch[] {
  if (!removed.size) return []
  const patches: Patch[] = []
  for (const s of source.simple) {
    if (s.type !== 'LinkStyle') continue
    const text = slice(source.code, s.range)
    const found = /^(\s*linkStyle\s+)([\d\s,]+)(?=\s)/.exec(text)
    if (!found) continue
    const kept = found[2]
      .split(',')
      .map((n) => Number(n.trim()))
      .filter((n) => !removed.has(n))
      .map((n) => n - [...removed].filter((r) => r < n).length)
    if (kept.length) {
      const start = s.range.start + found[1].length
      patches.push({ start, end: start + found[2].trimEnd().length, text: kept.join(',') })
    } else patches.push({ ...wholeLine(source.code, s.range), text: '' })
  }
  return patches
}

/** Every edge with its place in the model, which is the number `linkStyle` uses. */
function numbered(source: Source) {
  const left = source.model.edges.map((e, i) => ({ e, i }))
  const numbers = new Map<FlowEdge, number>()
  for (const chain of source.chains)
    for (const edge of chain.edges) {
      const at = left.findIndex(({ e }) => e.id === edge.edgeId && e.start === edge.from && e.end === edge.to)
      if (at >= 0) numbers.set(edge, left.splice(at, 1)[0].i)
    }
  return numbers
}

interface Rewrite {
  dropNodes?: Set<string>
  /** What to write for a line: new arrow text, or null to remove it. */
  link?: (edge: FlowEdge) => string | null | undefined
}

/**
 * Writes a statement such as `a --> b & c --> d` as one line per connection, with some of it
 * changed. Shapes that lose their last mention here are kept on lines of their own.
 */
function unchain(source: Source, chain: Chain, { dropNodes = new Set(), link }: Rewrite, elsewhere: (id: string) => boolean): Patch | null {
  const { code } = source
  const lines: string[] = []
  const rich = new Map<string, string[]>()
  for (const m of chain.mentions) {
    const text = slice(code, m.range).trim()
    const list = rich.get(m.name) ?? []
    if (text !== m.name) list.push(text)
    rich.set(m.name, list)
  }
  const written = new Set<string>()
  const mention = (id: string) => {
    written.add(id)
    return rich.get(id)?.shift() ?? id
  }
  for (const edge of chain.edges) {
    if (dropNodes.has(edge.from) || dropNodes.has(edge.to)) continue
    const arrow = link?.(edge)
    if (arrow === null) continue
    const from = mention(edge.from)
    lines.push(`${from} ${arrow ?? slice(code, edge.linkRange).trim()} ${mention(edge.to)}`)
  }
  for (const [id, texts] of rich) {
    if (dropNodes.has(id)) continue
    if (!written.has(id) && !texts.length && (chain.group !== null || !elsewhere(id))) texts.push(id)
    lines.push(...texts)
  }
  if (!lines.length) return { ...wholeLine(code, chain.stmt.range), text: '' }
  const indent = indentAt(code, chain.stmt.range.start)
  const tail = /[ \t]*$/.exec(slice(code, chain.stmt.range))![0].length
  return { start: chain.stmt.range.start, end: chain.stmt.range.end - tail, text: lines.join(`\n${indent}`) }
}

function mentionedOutside(source: Source, chain: Chain) {
  const ids = new Set(source.chains.filter((c) => c !== chain).flatMap((c) => c.mentions.map((m) => m.name)))
  return (id: string) => ids.has(id)
}

function writeLink(e: Source['model']['edges'][number], change: Partial<Omit<FlowLine, 'id' | 'source' | 'target'>>): string {
  const kind = /(point|circle|cross)$/.exec(e.type)?.[1] as Head | undefined
  const style = change.style ?? (e.stroke as LineStyle)
  const end = change.end ?? kind ?? 'open'
  // Mermaid draws a start head only as a pair with the same head at the end.
  const start = (change.start ?? (e.type.startsWith('double') ? end : 'open')) === 'open' ? 'open' : end
  const length = Math.max(1, e.length ?? 1)
  const id = e.isUserDefinedId ? `${e.id}@` : ''
  const label = change.text ?? readText(e.text)
  const heads = { open: ['', ''], point: ['<', '>'], circle: ['o', 'o'], cross: ['x', 'x'] }
  let arrow: string
  if (style === 'invisible') arrow = '~'.repeat(length + 2)
  else {
    const body =
      style === 'dotted' ? `-${'.'.repeat(length)}-` : (style === 'thick' ? '=' : '-').repeat(length + (end === 'open' ? 2 : 1))
    arrow = heads[start][0] + body + heads[end][1]
  }
  return id + arrow + (label && style !== 'invisible' ? `|${writeText(label)}|` : '')
}

export function setLine(code: string, id: string, change: Partial<Omit<FlowLine, 'id' | 'source' | 'target'>>): string {
  const source = read(code)
  const model = source.model.edges.find((e) => e.id === id)
  const chain = source.chains.find((c) => c.edges.some((e) => e.edgeId === id))
  if (!model || !chain) return code
  const edge = chain.edges.find((e) => e.edgeId === id)!
  const shared = chain.edges.some((e) => e !== edge && e.linkRange.start === edge.linkRange.start)
  if (!shared) {
    const written = slice(code, edge.linkRange)
    const lead = /^\s*/.exec(written)![0]
    const tail = /\s*$/.exec(written)![0]
    return patch(code, [{ ...edge.linkRange, text: (lead || ' ').concat(writeLink(model, change), tail || ' ') }])
  }
  // `a & b --> c` draws two lines with one arrow, so they have to be written apart first.
  const text = unchain(source, chain, { link: (e) => (e === edge ? writeLink(model, change) : undefined) }, mentionedOutside(source, chain))
  return text ? patch(code, [text]) : code
}

/** Takes ids out of `class a,b hot`, `style a …` and `click a …` statements. */
function forget(source: Source, ids: Set<string>): Patch[] {
  const patches: Patch[] = []
  for (const s of source.simple) {
    if (!['Style', 'Class', 'Click'].includes(s.type) || !s.refs.some((r) => ids.has(r))) continue
    const text = slice(source.code, s.range)
    const found = /^(\s*(?:style|class|click)\s+)([^\s,]+(?:\s*,\s*[^\s,]+)*)/.exec(text)
    if (!found) continue
    const names = found[2].split(',').map((n) => n.trim())
    const kept = names.filter((n) => !ids.has(n))
    if (kept.length === names.length) continue
    if (kept.length) {
      const start = s.range.start + found[1].length
      patches.push({ start, end: start + found[2].length, text: kept.join(',') })
    } else patches.push({ ...wholeLine(source.code, s.range), text: '' })
  }
  return patches
}

/** Removes shapes, lines and subgraph frames. The shapes inside a removed frame stay. */
export function remove(code: string, ids: readonly string[]): string {
  let out = code
  for (const id of ids) if (read(out).groups.some((g) => g.name === id)) out = ungroup(out, id)

  const source = read(out)
  const gone = new Set(ids.filter((id) => source.model.vertices.some((v) => v.id === id)))
  const goneLines = new Set(ids)
  const isGone = (e: FlowEdge) => goneLines.has(e.edgeId) || gone.has(e.from) || gone.has(e.to)
  const numbers = numbered(source)
  const removed = new Set<number>()
  const affected = source.chains.filter((c) => c.edges.some(isGone) || c.mentions.some((m) => gone.has(m.name)))
  for (const [edge, number] of numbers) if (isGone(edge)) removed.add(number)

  // A shape may be mentioned only in statements that are all being rewritten: the first keeps it.
  const kept = new Set(source.chains.filter((c) => !affected.includes(c)).flatMap((c) => c.mentions.map((m) => m.name)))
  const patches: Patch[] = []
  for (const chain of affected) {
    const text = unchain(source, chain, { dropNodes: gone, link: (e) => (isGone(e) ? null : undefined) }, (id) => kept.has(id))
    chain.mentions.forEach((m) => kept.add(m.name))
    if (text) patches.push(text)
  }
  return patch(out, [...patches, ...renumber(source, removed), ...forget(source, gone)])
}

/** Takes away a subgraph's frame and leaves what is inside it. */
function ungroup(code: string, id: string): string {
  const before = read(code)
  const goneLines = before.model.edges.filter((e) => e.start === id || e.end === id).map((e) => e.id)
  const clean = goneLines.length ? remove(code, goneLines) : code
  const source = read(clean)
  const graph = source.groups.find((g) => g.name === id)
  if (!graph) return clean
  const text = slice(clean, graph.range)
  const lineEnd = text.indexOf('\n')
  const end = text.lastIndexOf('end')
  let inner = lineEnd < 0 ? '' : text.slice(lineEnd + 1, Math.max(lineEnd + 1, end))
  inner = inner.replace(/^[ \t]*direction\s+\w+[ \t]*;?[ \t]*\n/m, (line, at: number) =>
    // Only the frame's own direction goes, not one of a subgraph inside it.
    /\bsubgraph\b/.test(inner.slice(0, at)) ? line : '',
  )
  const body = inner
    .replace(/[ \t]*$/, '')
    .split('\n')
    .map((l) => l.replace(/^ {2}|^\t/, ''))
    .join('\n')
  const patches: Patch[] = [{ ...wholeLine(clean, graph.range), text: body }]
  // Mentions of the frame itself, such as a line of its own, would turn into a new shape.
  for (const chain of source.chains)
    if (chain.mentions.some((m) => m.name === id) && chain.stmt.range.start >= graph.range.end)
      patches.push(unchain(source, chain, { dropNodes: new Set([id]) }, () => true)!)
  return patch(clean, [...patches, ...forget(source, new Set([id]))])
}

export function group(code: string, members: readonly string[], title: string): { id: string; code: string } {
  const source = read(code)
  const id = freshId(source, 'group')
  const lines = [`subgraph ${id} [${writeText(title)}]`, ...members.map((m) => `  ${m}`), 'end']
  return { id, code: patch(code, [append(source, lines)]) }
}

export function setGroupTitle(code: string, id: string, title: string): string {
  const source = read(code)
  const graph = source.groups.find((g) => g.name === id)
  if (!graph) return code
  const line = code.slice(graph.range.start, (code.indexOf('\n', graph.range.start) + 1 || code.length + 1) - 1)
  const bracket = /^(\s*subgraph\s+[^\s[]+\s*\[)(.*?)(\][ \t]*;?[ \t]*)$/.exec(line)
  if (bracket) {
    const start = graph.range.start + bracket[1].length
    return patch(code, [{ start, end: start + bracket[2].length, text: writeText(title) }])
  }
  const bare = /^(\s*subgraph\b)[ \t]*(.*?)[ \t]*$/.exec(line)!
  const start = graph.range.start + bare[1].length
  return patch(code, [{ start, end: graph.range.start + line.length, text: ` ${id} [${writeText(title)}]` }])
}

/** Sets or clears a shape's own colours, keeping anything else its `style` line says. */
export function setColours(code: string, id: string, colours: { fill: string; stroke: string; color: string } | null): string {
  const source = read(code)
  const names = ['fill', 'stroke', 'color']
  const own = source.simple.findLast((s) => s.type === 'Style' && s.refs.length === 1 && s.refs[0] === id)
  const wanted = colours ? names.map((n) => `${n}:${colours[n as keyof typeof colours]}`) : []
  if (!own) return colours ? patch(code, [append(source, [`style ${id} ${wanted.join(',')}`])]) : code
  const text = slice(code, own.range)
  const css = text.replace(/^\s*style\s+\S+\s*/, '').trimEnd()
  const others = css.split(',').filter((rule) => rule.trim() && !names.includes(rule.split(':')[0].trim()))
  const rules = [...wanted, ...others]
  if (!rules.length) return patch(code, [{ ...wholeLine(code, own.range), text: '' }])
  const lead = /^\s*/.exec(text)![0]
  return patch(code, [{ ...own.range, text: `${lead}style ${id} ${rules.join(',')}` }])
}

export function setDirection(code: string, direction: FlowDirection): string {
  const { header } = read(code)
  if (!header) return code
  const text = slice(code, header.range)
  const keyword = /^\s*[\w-]+/.exec(text)![0]
  const tail = /[\s;]*$/.exec(text)![0]
  return patch(code, [{ ...header.range, text: `${keyword} ${direction}${tail}` }])
}
