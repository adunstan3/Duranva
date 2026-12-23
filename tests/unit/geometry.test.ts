import { describe, expect, it } from 'vitest'
import { fitBounds, toCanvas, zoomAt } from '../../src/renderer/src/editor/camera'
import { boundsFromDrag, handles, mapBounds, resizeBounds } from '../../src/renderer/src/scene/geometry'

const box = { x: 100, y: 100, width: 200, height: 100 }

describe('boundsFromDrag', () => {
  it('works in any direction', () => {
    expect(boundsFromDrag({ x: 50, y: 60 }, { x: 10, y: 20 })).toEqual({ x: 10, y: 20, width: 40, height: 40 })
  })
  it('makes a square from the longer side', () => {
    expect(boundsFromDrag({ x: 0, y: 0 }, { x: -30, y: 10 }, true)).toEqual({ x: -30, y: 0, width: 30, height: 30 })
  })
})

describe('resizeBounds', () => {
  it('keeps the opposite corner still', () => {
    expect(resizeBounds(box, 'nw', { x: 20, y: 10 })).toEqual({ x: 120, y: 110, width: 180, height: 90 })
  })
  it('changes one axis from a side handle', () => {
    expect(resizeBounds(box, 'e', { x: 50, y: 99 })).toEqual({ x: 100, y: 100, width: 250, height: 100 })
  })
  it('keeps the aspect ratio from a corner', () => {
    expect(resizeBounds(box, 'se', { x: 200, y: 0 }, true)).toEqual({ x: 100, y: 100, width: 400, height: 200 })
  })
  it('never collapses or flips when dragged past the far side', () => {
    for (const handle of handles)
      for (const locked of [false, true])
        for (const distance of [-5000, 5000]) {
          const result = resizeBounds(box, handle, { x: distance, y: distance }, locked)
          expect(result.width).toBeGreaterThanOrEqual(1)
          expect(result.height).toBeGreaterThanOrEqual(1)
        }
  })
})

it('scales the contents of a selection in proportion', () => {
  const to = { x: 0, y: 0, width: 400, height: 50 }
  expect(mapBounds({ x: 150, y: 150, width: 50, height: 50 }, box, to)).toEqual({ x: 100, y: 25, width: 100, height: 25 })
})

describe('camera', () => {
  it('zooms around the pointer and respects the limits', () => {
    const anchor = { x: 300, y: 200 }
    const camera = { x: 40, y: -20, zoom: 1.5 }
    for (const zoom of [3, 0.0001, 9999]) {
      const after = toCanvas(zoomAt(camera, anchor, zoom), anchor)
      expect(after.x).toBeCloseTo(toCanvas(camera, anchor).x)
      expect(after.y).toBeCloseTo(toCanvas(camera, anchor).y)
    }
    expect(zoomAt(camera, anchor, 9999).zoom).toBe(20)
    expect(zoomAt(camera, anchor, 0.0001).zoom).toBe(0.05)
  })
  it('centres the content in the part beside the toolbar when fitting', () => {
    const view = { width: 1000, height: 600 }
    const centre = toCanvas(fitBounds(box, view), { x: 544, y: 300 })
    expect(centre.x).toBeCloseTo(200)
    expect(centre.y).toBeCloseTo(150)
  })
})
