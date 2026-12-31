import { useReactFlow } from '@xyflow/react'
import { useCallback } from 'react'
import { canAnimate, GLIDE_MS } from '../model/motion'
import { useLagoon } from '../model/store'

/** Room left around a fitted diagram, with more below for the zoom buttons. */
const SIDE = 40
const TOP = 40
const BOTTOM = 72
export const MIN_ZOOM = 0.05
export const MAX_ZOOM = 3

/** The view the last fit led to, to know whether it was moved by hand since. */
let fitted = { x: 0, y: 0, zoom: 1 }
let arrivesAt = 0

/** Brings the whole drawing into view. React Flow only knows the shapes that can be moved. */
export function useFit() {
  const { setViewport } = useReactFlow()
  return useCallback((smooth = false) => {
    const { arriving, scene: drawn } = useLagoon.getState()
    const scene = arriving ?? drawn
    const area = document.querySelector('.canvas')?.getBoundingClientRect()
    if (!scene || !area) return
    const { corner, width, height } = scene
    const empty = width < 20
    const zoom = empty
      ? 1
      : Math.max(MIN_ZOOM, Math.min(1.1, (area.width - SIDE * 2) / width, (area.height - TOP - BOTTOM) / height))
    fitted = {
      zoom,
      x: area.width / 2 - (corner.x + width / 2) * zoom,
      y: TOP + (area.height - TOP - BOTTOM) / 2 - (corner.y + height / 2) * zoom,
    }
    const duration = smooth && canAnimate() ? GLIDE_MS : 0
    arrivesAt = performance.now() + duration
    void setViewport(fitted, { duration })
  }, [setViewport])
}

/** Fits again, unless someone has zoomed or moved the view since the last time. */
export function useRefit() {
  const { getViewport } = useReactFlow()
  const fit = useFit()
  return useCallback(() => {
    const { x, y, zoom } = getViewport()
    const arriving = performance.now() < arrivesAt
    if (arriving || (Math.abs(x - fitted.x) < 1 && Math.abs(y - fitted.y) < 1 && Math.abs(zoom - fitted.zoom) < 0.001)) fit()
  }, [getViewport, fit])
}
