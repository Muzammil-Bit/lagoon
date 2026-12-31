import geist from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'
import { drawDiagram, drawText } from '../mermaid/engine'
import { paperFor } from '../mermaid/theme'
import { useLagoon } from './store'

let font: Promise<string> | undefined

async function readFont(): Promise<string> {
  const blob = await (await fetch(geist)).blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** The diagram in light colours as a file that looks the same anywhere: its font goes along. */
async function toSvg() {
  const { doc } = useLagoon.getState()
  const [scene, data] = await Promise.all([drawDiagram(doc.code, doc.positions, 'light'), (font ??= readFont())])
  const face = `<style>@font-face{font-family:"Geist Variable";font-weight:100 900;src:url(${data}) format("woff2")}</style>`
  const width = Math.ceil(scene.width)
  const height = Math.ceil(scene.height)
  const svg = scene.svg
    .replace(/^<svg([^>]*?) width="100%"/, `<svg$1 width="${width}" height="${height}"`)
    .replace(/^<svg[^>]*>/, (tag) => tag + face)
  return { svg, width, height }
}

async function toPng(): Promise<Blob> {
  const { svg, width, height } = await toSvg()
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  // Twice the size for sharp text, within what browsers allow a canvas to be.
  const scale = Math.min(2, 8000 / width, 8000 / height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d')!
  context.fillStyle = paperFor(useLagoon.getState().doc.code) === 'dark' ? '#1f2020' : '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image is too large'))), 'image/png'),
  )
}

function save(blob: Blob, extension: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${useLagoon.getState().name.trim().replace(/[\\/:*?"<>|]/g, '-') || 'diagram'}.${extension}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export const downloadSvg = async () => save(new Blob([(await toSvg()).svg], { type: 'image/svg+xml' }), 'svg')
export const downloadPng = async () => save(await toPng(), 'png')
export const downloadCode = async () => save(new Blob([useLagoon.getState().doc.code], { type: 'text/plain' }), 'mmd')
export const copyCode = () => navigator.clipboard.writeText(useLagoon.getState().doc.code)
export const copyText = async () => navigator.clipboard.writeText(await drawText(useLagoon.getState().doc.code))
