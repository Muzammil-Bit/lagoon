import * as files from '../model/export'
import { useLagoon } from '../model/store'

interface Export {
  label: string
  run: () => Promise<void>
  done?: string
  /** Works while the code has a mistake too. */
  always?: boolean
}

export const EXPORTS: Export[] = [
  { label: 'Copy Mermaid code', run: files.copyCode, done: 'Mermaid code copied', always: true },
  { label: 'Copy as plain text drawing', run: files.copyText, done: 'Text drawing copied' },
  { label: 'Download PNG', run: files.downloadPng },
  { label: 'Download SVG', run: files.downloadSvg },
  { label: 'Download Mermaid file', run: files.downloadCode, always: true },
]

export async function runExport({ label, run, done }: Export) {
  const { say } = useLagoon.getState()
  try {
    await run()
    if (done) say({ text: done })
  } catch (error) {
    console.error(error)
    say({ text: `${label} didn’t work: ${error instanceof Error ? error.message : 'unknown problem'}` })
  }
}
