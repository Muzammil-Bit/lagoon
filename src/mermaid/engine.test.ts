import { describe, expect, it } from 'vitest'
import { drawDiagram, drawPreview, drawText, redraw } from './engine'
import { TEMPLATES } from './templates'

describe.each(TEMPLATES)('$name', ({ code, type }) => {
  it('draws in light and dark', async () => {
    const light = await drawDiagram(code, null, 'light')
    const dark = await drawDiagram(code, null, 'dark')
    expect(light.svg).toMatch(/^<svg/)
    expect(light.svg).not.toBe(dark.svg)
    expect(light.width).toBeGreaterThan(40)
    expect(light.warnings).toEqual([])
    expect(await drawPreview(code, 'light')).toMatch(/^<svg/)
    void type
  })
  it('keeps shapes where they are put', async () => {
    const scene = await drawDiagram(code, null, 'light')
    if (!scene.movable) return
    expect(scene.nodes.length).toBeGreaterThan(1)
    const positions = Object.fromEntries(scene.nodes.map((n) => [n.id, { x: n.x, y: n.y }]))
    const [first] = scene.nodes
    positions[first.id] = { x: positions[first.id].x - 300, y: positions[first.id].y - 200 }
    const moved = redraw(scene, positions)
    for (const n of moved.nodes) {
      expect(n.x).toBeCloseTo(positions[n.id].x, 0)
      expect(n.y).toBeCloseTo(positions[n.id].y, 0)
    }
    expect(moved.edges).toHaveLength(scene.edges.length)
  })
})

it('writes a text version', async () => {
  expect(await drawText('flowchart LR\n a[One] --> b[Two]')).toContain('One')
})
