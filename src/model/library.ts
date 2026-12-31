import Dexie, { liveQuery, type EntityTable } from 'dexie'
import type { Template } from '../mermaid/templates'
import { useLagoon, type Doc, type State } from './store'

export interface SavedDiagram {
  id: string
  name: string
  doc: Doc
  updatedAt: number
}

/** The first version of Lagoon saved every shape. Now the code is enough, plus where shapes were put. */
interface OldDoc {
  code: string
  nodes?: { id: string; x: number; y: number }[]
}
export function upgradeDoc(doc: OldDoc | Doc): Doc {
  if ('positions' in doc) return doc
  const nodes = doc.nodes ?? []
  return { code: doc.code, positions: nodes.length ? Object.fromEntries(nodes.map(({ id, x, y }) => [id, { x, y }])) : null }
}

const db = new Dexie('lagoon') as Dexie & { diagrams: EntityTable<SavedDiagram, 'id'> }
db.version(1).stores({ diagrams: 'id, updatedAt' })
db.version(2)
  .stores({ diagrams: 'id, updatedAt' })
  .upgrade((tx) =>
    tx
      .table('diagrams')
      .toCollection()
      .modify((row: { doc: OldDoc | Doc }) => {
        row.doc = upgradeDoc(row.doc)
      }),
  )
// Another tab with a newer Lagoon needs this one to let go of the database.
db.on('versionchange', () => location.reload())

const SAVE_DELAY_MS = 300
const FIRST: Template = {
  type: 'flowchart',
  name: 'Checkout flow',
  group: 'Flows',
  code: `flowchart LR
  cart([Cart opened]) --> member{Signed in?}
  member -->|Yes| ship[Shipping details]
  member -->|No| login[Sign in]
  login --> ship
  ship --> order[Save order]
`,
}
export const BLANK: Template = { type: 'flowchart', name: 'Blank flowchart', group: 'Flows', code: 'flowchart LR\n' }

const lagoon = () => useLagoon.getState()

let timer: ReturnType<typeof setTimeout> | undefined
let version = 0
let written = 0
/** When the open diagram was last read or written here, to notice changes from another tab. */
let seenAt = 0

async function write() {
  clearTimeout(timer)
  if (written === version) return
  const saving = version
  const { id, name, doc, dragStart } = lagoon()
  try {
    const updatedAt = Date.now()
    await db.diagrams.put({ id, name, doc: dragStart ?? doc, updatedAt })
    seenAt = Math.max(seenAt, updatedAt)
    written = Math.max(written, saving)
    if (version === saving) useLagoon.setState({ save: 'saved' })
  } catch (error) {
    console.error('Could not save', error)
    useLagoon.setState({ save: 'failed' })
  }
}

/** Finishes saving the open diagram. False when that is not possible, so that it must stay open. */
async function settle(): Promise<boolean> {
  for (let i = 0; i < 3 && written !== version; i++) await write()
  if (written === version) return true
  lagoon().say({ text: 'This diagram could not be saved, so it stays open. Copy its code to keep it.' })
  return false
}

function show(row: SavedDiagram, address: 'push' | 'replace' = 'push') {
  written = version
  seenAt = row.updatedAt
  lagoon().load(row)
  useLagoon.setState({ save: 'saved' })
  if (typeof history === 'undefined' || location.hash === `#${row.id}`) return
  if (address === 'push') history.pushState(null, '', `#${row.id}`)
  else history.replaceState(null, '', `#${row.id}`)
}

export async function openDiagram(id: string): Promise<void> {
  if (id === lagoon().id || !(await settle())) return
  const row = await db.diagrams.get(id)
  if (row) show(row)
}

async function freeName(name: string): Promise<string> {
  const names = new Set((await db.diagrams.toArray()).map((d) => d.name))
  let free = name
  for (let i = 2; names.has(free); i++) free = `${name} ${i}`
  return free
}

async function add(name: string, doc: Doc, address?: 'replace') {
  const row = { id: crypto.randomUUID() as string, name: await freeName(name), doc, updatedAt: Date.now() }
  await db.diagrams.add(row)
  show(row, address)
}

export async function createDiagram(template: Template): Promise<void> {
  if (await settle()) await add(template === BLANK ? 'Untitled' : template.name, { code: template.code, positions: null })
}

export async function duplicateDiagram(id: string): Promise<void> {
  if (!(await settle())) return
  const row = await db.diagrams.get(id)
  if (row) await add(`${row.name} copy`, row.doc)
}

export async function renameDiagram(id: string, name: string): Promise<void> {
  if (id === lagoon().id) lagoon().rename(name)
  else await db.diagrams.update(id, { name })
}

export async function deleteDiagram(id: string): Promise<void> {
  if (!(await settle())) return
  const row = await db.diagrams.get(id)
  if (!row) return
  if (id === lagoon().id) {
    const next = await db.diagrams.orderBy('updatedAt').reverse().filter((d) => d.id !== id).first()
    if (next) show(next, 'replace')
    else await add('Untitled', { code: BLANK.code, positions: null }, 'replace')
  }
  await db.diagrams.delete(id)
  lagoon().say({
    text: `Deleted “${row.name || 'Untitled'}”`,
    action: {
      label: 'Undo',
      run: () => void db.diagrams.put(row).then(() => openDiagram(id)),
    },
  })
}

/** Calls back with every saved diagram, newest first, now and after each change in any tab. */
export function watchDiagrams(callback: (diagrams: SavedDiagram[]) => void): () => void {
  const watch = liveQuery(() => db.diagrams.orderBy('updatedAt').reverse().toArray()).subscribe({
    next: callback,
    error: (error) => console.error('Could not list diagrams', error),
  })
  return () => watch.unsubscribe()
}

function onChange(state: State, before: State) {
  if (state.id !== before.id || state.dragStart) return
  if (state.doc === before.doc && state.name === before.name && !before.dragStart) return
  version++
  if (state.save !== 'saving') useLagoon.setState({ save: 'saving' })
  clearTimeout(timer)
  timer = setTimeout(write, SAVE_DELAY_MS)
}

async function onVisible() {
  if (document.hidden) return void write()
  if (written !== version || lagoon().dragStart || lagoon().editing) return
  const row = await db.diagrams.get(lagoon().id).catch(() => undefined)
  if (row && row.updatedAt > seenAt && written === version) show(row, 'replace')
}

/** Opens a diagram, then saves every change. Returns a function that stops saving. */
export async function startLibrary(): Promise<() => void> {
  const wanted = typeof location === 'undefined' ? '' : location.hash.slice(1)
  try {
    const row = (wanted && (await db.diagrams.get(wanted))) || (await db.diagrams.orderBy('updatedAt').last())
    if (row) show(row, 'replace')
    else await add(FIRST.name, { code: FIRST.code, positions: null }, 'replace')
  } catch (error) {
    console.error('Could not open saved diagrams', error)
    lagoon().load({ id: crypto.randomUUID(), name: FIRST.name, doc: { code: FIRST.code, positions: null } })
    useLagoon.setState({ save: 'failed' })
  }

  const unsubscribe = useLagoon.subscribe(onChange)
  if (typeof document === 'undefined') {
    return () => {
      unsubscribe()
      void write()
    }
  }
  const onLeave = () => void write()
  const onAddress = () => void openDiagram(location.hash.slice(1))
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('pagehide', onLeave)
  window.addEventListener('popstate', onAddress)
  return () => {
    unsubscribe()
    void write()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('pagehide', onLeave)
    window.removeEventListener('popstate', onAddress)
  }
}

