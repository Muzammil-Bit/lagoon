import { useReactFlow } from '@xyflow/react'
import { freeSpot } from '../mermaid/layout'
import { useLagoon } from '../model/store'

/** Adds a shape in the middle of what is in view, for when no pointer says where. */
export function useAddInView() {
  const { screenToFlowPosition } = useReactFlow()
  return (shape: string) => {
    const area = document.querySelector('.canvas')!.getBoundingClientRect()
    const centre = screenToFlowPosition({ x: area.x + area.width / 2, y: area.y + area.height / 2 })
    const { scene, addNode } = useLagoon.getState()
    addNode(shape, freeSpot(scene?.nodes ?? [], { ...centre, width: 110, height: 44 }))
  }
}
