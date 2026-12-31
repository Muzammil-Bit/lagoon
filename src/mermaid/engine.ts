import type { AstNode, Range, SymbolOccurrence } from '@mermaid-js/core/parser-kit'
import { layered, type LayoutEngine, type Point } from '@mermaid-js/core/layout'
import mermaid, { type LayoutLoader, type Prepared } from 'mermaid'
import { movable, withPositions, type Positions } from './layout'
import type { Box } from './route'
import { choosesTheme, finish, radarColours, seriesFor, themeVariables, type Scheme } from './theme'

export interface SceneNode extends Box {
  id: string
  parent?: string
}
export interface SceneEdge {
  id: string
  source: string
  target: string
  points: Point[]
  label?: Point
}

/** A drawn diagram: Mermaid's SVG, and where everything in it is. */
export interface Scene {
  code: string
  scheme: Scheme
  /** Mermaid's name for the diagram type. */
  type: string
  svg: string
  /** Where the drawing's top left corner goes on the canvas. */
  corner: Point
  width: number
  height: number
  /** Whether shapes can be dragged. Charts and sequences lay themselves out. */
  movable: boolean
  nodes: SceneNode[]
  groups: SceneNode[]
  edges: SceneEdge[]
  ast: AstNode
  symbols: readonly SymbolOccurrence[]
  layout: string
  warnings: string[]
}

export class DiagramError extends Error {}

/** The engines a diagram can name, wrapped so that shapes can be moved. */
const ENGINES: Record<string, () => Promise<LayoutEngine>> = {
  layered: async () => layered,
  tree: async () => (await import('@mermaid-js/core/layout/tree')).tree,
  compass: async () => (await import('@mermaid-js/core/layout/compass')).compass,
}

const wrappedName = (name: string) => `lagoon-${name}`
let started: Promise<void> | undefined
let math: Promise<void> | undefined
let icons: Promise<void> | undefined

function start() {
  return (started ??= (async () => {
    const [{ default: elk }, { default: tidyTree }] = await Promise.all([
      import('@mermaid-js/layout-elk'),
      import('@mermaid-js/layout-tidy-tree'),
    ])
    for (const loader of [...elk, ...tidyTree]) ENGINES[loader.name] = loader.loader as () => Promise<LayoutEngine>
    mermaid.registerLayoutLoaders([
      ...(elk as readonly LayoutLoader[]),
      ...(tidyTree as readonly LayoutLoader[]),
      ...Object.entries(ENGINES).map(([name, load]): LayoutLoader => ({ name: wrappedName(name), loader: async () => movable(await load()) })),
    ])
    mermaid.initialize({ startOnLoad: false })
  })())
}

/** Maths and icons are large, so they load only for a diagram that has some. */
async function loadExtras(code: string) {
  if (code.includes('$$'))
    await (math ??= import('@mermaid-js/plugin-math').then((m) => mermaid.registerPlugins([m.math])))
  if (/\b(fa[bsrlk]?|logos|mdi):|\bicon\b|::icon\(|\((cloud|database|disk|internet|server|[\w-]+:[\w-]+)\)/.test(code))
    await (icons ??= import('@mermaid-js/plugin-icons').then(async (m) => {
      await mermaid.registerPlugins([m.icons])
      const solid = () => import('@iconify-json/fa6-solid').then((p) => p.icons)
      const brands = () => import('@iconify-json/fa6-brands').then((p) => p.icons)
      mermaid.registerIconPacks([
        { name: 'fa', loader: solid },
        { name: 'fas', loader: solid },
        { name: 'fab', loader: brands },
        { name: 'far', loader: () => import('@iconify-json/fa6-regular').then((p) => p.icons) },
        { name: 'fa6-solid', loader: solid },
        { name: 'fa6-brands', loader: brands },
        { name: 'logos', loader: () => import('@iconify-json/logos').then((p) => p.icons) },
        { name: 'mdi', loader: () => import('@iconify-json/mdi').then((p) => p.icons) },
      ])
    }))
}

/** Snugger shapes than Mermaid's own. A diagram's settings still win over these. */
const SIZES = { flowchart: { minNodeWidth: 56, padding: 12 }, state: { minNodeWidth: 56 }, agentflow: { minNodeWidth: 56 } }

function configFor(code: string, scheme: Scheme) {
  if (choosesTheme(code)) return SIZES
  const radar = /^\s*radar/m.test(code) ? radarColours(scheme) : {}
  return {
    ...SIZES,
    theme: 'base' as const,
    themeVariables: { ...themeVariables(scheme), ...radar },
    journey: { actorColours: seriesFor(scheme) },
  }
}

/** After the code, so that every position in the code still holds. */
const withLayout = (code: string, name: string) => `${code}\n%%{init: ${JSON.stringify({ layout: name })}}%%\n`

let drawings = 0

function draw(
  code: string,
  positions: Positions | null,
  scheme: Scheme,
  about: Pick<Scene, 'type' | 'ast' | 'symbols' | 'layout'>,
): Scene {
  const wrapped = about.layout in ENGINES
  const options = { id: `drawing-${++drawings}`, config: configFor(code, scheme) }
  const spread = about.type !== 'mindmap'
  const { value, drawn } = withPositions(positions, spread, () =>
    mermaid.renderSync(wrapped ? withLayout(code, wrappedName(about.layout)) : code, options),
  )
  // The view box starts above zero when there is a title, or left of it in some types.
  const [left, top] = (/viewBox="(\S+) (\S+) /.exec(value.svg)?.slice(1) ?? ['0', '0']).map(Number)
  const base = {
    ...about,
    code,
    scheme,
    svg: choosesTheme(code) ? value.svg : finish(value.svg, scheme),
    width: value.width,
    height: value.height,
    warnings: value.warnings.filter((w) => !/^(LAYOUT_|ARCHITECTURE_PLACEMENT)/.test(w.code)).map((w) => w.message),
  }
  if (!drawn) return { ...base, corner: { x: left, y: top }, movable: false, nodes: [], groups: [], edges: [] }

  const { graph, model, origin } = drawn
  const place = <P extends Point>(p: P) => ({ ...p, x: p.x + origin.x, y: p.y + origin.y })
  const boxes = (list: readonly { id: string; parent?: string }[], from: ReadonlyMap<string, Box>) =>
    list.flatMap(({ id, parent }): SceneNode[] => {
      const box = from.get(id)
      if (!box) return []
      const { x, y, width, height } = box
      return [{ id, parent, ...place({ x, y }), width, height }]
    })
  return {
    ...base,
    corner: { x: origin.x + left, y: origin.y + top },
    movable: true,
    nodes: boxes(graph.nodes, model.nodes),
    groups: boxes(graph.groups, model.groups),
    edges: graph.edges.flatMap((e): SceneEdge[] => {
      const route = model.edges.get(e.id)
      if (!route) return []
      return [
        {
          id: e.id,
          source: e.source,
          target: e.target,
          points: route.points.map((p) => place({ x: p.x, y: p.y })),
          label: route.label && place(route.label),
        },
      ]
    }),
  }
}

function explain(error: unknown): DiagramError {
  const text = error instanceof Error ? error.message : String(error)
  const at = /^Error at line (\d+), column \d+: ([^\n]*)/.exec(text)
  return new DiagramError((at ? `Line ${at[1]}: ${at[2]}` : text.split('\n')[0]).replace(/`/g, ''))
}

/** Parses and draws a diagram of any type. Throws a `DiagramError` when the code has a mistake. */
export async function drawDiagram(code: string, positions: Positions | null, scheme: Scheme): Promise<Scene> {
  await Promise.all([start(), loadExtras(code)])
  try {
    let prepared: Prepared = await mermaid.prepare(code, { config: configFor(code, scheme) })
    const layout = String(prepared.config.layout ?? 'layered').replace(/^dagre$/, 'layered')
    if (layout in ENGINES)
      prepared = await mermaid.prepare(withLayout(code, wrappedName(layout)), { config: configFor(code, scheme) })
    return draw(code, positions, scheme, {
      type: prepared.diagramType,
      ast: prepared.parse.ast,
      symbols: prepared.parse.symbols,
      layout,
    })
  } catch (error) {
    throw explain(error)
  }
}

/** Draws the same code again with shapes moved. Fast enough to run on every frame of a drag. */
export function redraw(scene: Scene, positions: Positions | null): Scene {
  return draw(scene.code, positions, scene.scheme, scene)
}

/** The diagram as plain text, for terminals and code comments. */
export async function drawText(code: string): Promise<string> {
  await Promise.all([start(), loadExtras(code)])
  try {
    return (await mermaid.render('text', code, { format: 'ascii' })).text
  } catch (error) {
    throw explain(error)
  }
}

export async function drawPreview(code: string, scheme: Scheme): Promise<string> {
  await Promise.all([start(), loadExtras(code)])
  return finish((await mermaid.render(`preview-${++drawings}`, code, { config: configFor(code, scheme) })).svg, scheme)
}

export function findAst(root: AstNode, id: string): AstNode | null {
  if (root.id === id) return root
  for (const child of root.children ?? []) {
    const found = findAst(child, id)
    if (found) return found
  }
  return null
}

export type { Range }
