import type { Range } from '@mermaid-js/core/parser-kit'
import type { Scene } from './engine'
import { findAst } from './engine'

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function find(code: string, text: string, within: Range): Range[] {
  const words = text.trim().split(/\s+/).map(escapeRegExp)
  if (!words[0]) return []
  const before = /^\w/.test(text.trim()) ? '(?<!\\w)' : ''
  const after = /\w$/.test(text.trim()) ? '(?!\\w)' : ''
  const pattern = new RegExp(before + words.join('(?:\\s|<br\\s*/?>)+') + after, 'g')
  return [...code.slice(within.start, within.end).matchAll(pattern)].map((m) => ({
    start: within.start + m.index,
    end: within.start + m.index + m[0].length,
  }))
}

/** The part of the code that drew an element, by the `data-ast` id Mermaid puts on it. */
export function sourceOf(scene: Scene, astId: string | null): Range | null {
  return (astId && findAst(scene.ast, astId)?.range) || null
}

/**
 * Where a piece of text drawn anywhere in a diagram is written in its code. A name is found
 * everywhere it is used, so that renaming it keeps the diagram connected. Returns nothing when
 * there is more than one candidate, because guessing could change the wrong one.
 */
export function locateText(scene: Scene, astId: string | null, shown: string): Range[] {
  const { code, symbols } = scene
  const near = sourceOf(scene, astId)
  const inside = near ? find(code, shown, near) : []
  const all = find(code, shown, { start: 0, end: code.length })
  const candidates = inside.length ? inside : all

  const holds = (outer: Range, inner: Range) => outer.start <= inner.start && outer.end >= inner.end
  const symbol = symbols.find((s) => candidates.some((c) => holds(s.range, c)))
  if (symbol && symbol.name === shown.trim()) {
    const uses = symbols.filter((s) => s.kind === symbol.kind && s.name === symbol.name)
    const ranges = uses.flatMap((s) => find(code, shown, s.range).slice(0, 1))
    return [...new Map(ranges.map((r) => [r.start, r])).values()]
  }
  return candidates.length === 1 ? candidates : []
}

/**
 * What a drawn text may be called in the code. Some types join a name with its number, as in
 * "Cats [3]", or put a caption in front, as in "Text: Users can sign in".
 */
export function namesFor(shown: string): string[] {
  return [shown, shown.replace(/\s+\[?[\d.,]+\]?$/, ''), shown.replace(/^[\w ]+:\s+/, '')].filter((name, i, all) => name && all.indexOf(name) === i)
}

export function replaceRanges(code: string, ranges: readonly Range[], text: string): string {
  return [...ranges].sort((a, b) => b.start - a.start).reduce((out, r) => out.slice(0, r.start) + text + out.slice(r.end), code)
}
