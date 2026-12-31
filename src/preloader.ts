import { useLagoon } from './model/store'

/** A slow or blocked font, or a diagram that takes long to draw, should not keep anyone out for longer than this. */
const LONGEST_MS = 4000
const FONTS = ['Geist Variable', 'Geist Mono Variable', 'Inter Variable', 'Gabarito Variable']

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
const nextFrame = () => new Promise((done) => requestAnimationFrame(done))

/**
 * Mermaid measures text to size its shapes, so the fonts have to be there before the first drawing too.
 * The letter asks for the Latin files only. Without it, Chrome gets every alphabet.
 */
export const fontsReady = () => Promise.race([Promise.allSettled(FONTS.map((font) => document.fonts.load(`14px '${font}'`, 'a'))), wait(LONGEST_MS)])

const firstDrawing = () =>
  new Promise<void>((done) => {
    const isDone = () => {
      const { scene, error } = useLagoon.getState()
      return scene !== null || error !== null
    }
    if (isDone()) return done()
    const stop = useLagoon.subscribe(() => {
      if (!isDone()) return
      stop()
      done()
    })
  })

/** Fades out the preloader in index.html once the first diagram is on the canvas. */
export async function hidePreloader() {
  await Promise.race([firstDrawing(), wait(LONGEST_MS)])
  // One frame to put the diagram on the page and one to fit it in view.
  await nextFrame()
  await nextFrame()
  const preloader = document.getElementById('preloader')
  preloader?.classList.add('done')
  await wait(200)
  preloader?.remove()
}
