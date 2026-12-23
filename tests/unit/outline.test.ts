import { equalProportion } from '../../src/renderer/src/scene/outline'
import { expect, it } from 'vitest'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { cornersOf } from '../../src/renderer/src/scene/outline'
import { parseElements } from '../../src/renderer/src/scene/validate'

const polygon = { ...createElement('polygon', { x: 0, y: 0, width: 200, height: 200 }), sides: 13, standsFlat: false }
const distances = (points: { x: number; y: number }[]) =>
  points.map((p, i) => {
    const next = points[(i + 1) % points.length]!
    return Math.hypot(p.x - next.x, p.y - next.y)
  })

it('makes a regular shape with 13 equal sides', () => {
  const corners = cornersOf(polygon)
  expect(corners).toHaveLength(13)
  const lengths = distances(corners)
  expect(Math.max(...lengths)).toBeCloseTo(Math.min(...lengths))
  for (const { x, y } of corners) expect(Math.hypot(x - 100, y - 100)).toBeCloseTo(100)
})

it('pulls every second corner in for a star', () => {
  const corners = cornersOf({ ...polygon, sides: 5, starDepth: 0.5 })
  expect(corners).toHaveLength(10)
  const radii = corners.map(({ x, y }) => Math.hypot(x - 100, y - 100))
  expect(radii[0]).toBeCloseTo(100)
  expect(radii[1]).toBeLessThan(50)
})

it('refuses an impossible number of sides from a file', () => {
  for (const sides of [2, 4.5, 1e9]) expect(parseElements([{ ...polygon, sides }])[0]!.sides).toBe(6)
  expect(parseElements([polygon])[0]!.sides).toBe(13)
})

it('fills its box with a flat side down, but leaves polygons from older drawings standing as they were', () => {
  for (const sides of [3, 4, 5, 6, 8, 13]) {
    const corners = cornersOf({ ...polygon, sides, standsFlat: true })
    const [xs, ys] = [corners.map((p) => p.x), corners.map((p) => p.y)]
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys)].map(Math.round)).toEqual([0, 200, 0])
    expect(ys.filter((y) => Math.abs(y - 200) < 1e-6)).toHaveLength(2)
  }
  const old: Record<string, unknown> = { ...polygon, sides: 6 }
  delete old.standsFlat
  expect(cornersOf(parseElements([old])[0]!)[0]).toEqual({ x: 100, y: 0 })
  expect(parseElements([{ ...old, standsFlat: true }])[0]!.standsFlat).toBe(true)
})

it('knows the proportion at which all sides are as long', () => {
  const difference = (kind: 'polygon' | 'triangle' | 'diamond', sides = 6, standsFlat = true) => {
    const shape = { ...createElement(kind, { x: 0, y: 0, width: 200, height: 200 }), sides, standsFlat }
    const corners = cornersOf({ ...shape, height: 200 * equalProportion(shape) })
    const lengths = corners.map((a, i) => {
      const b = corners[(i + 1) % corners.length]!
      return Math.hypot(a.x - b.x, a.y - b.y)
    })
    return Math.max(...lengths) - Math.min(...lengths)
  }
  for (const sides of [3, 4, 5, 6, 7, 8, 13]) {
    expect(difference('polygon', sides)).toBeCloseTo(0)
    expect(difference('polygon', sides, false)).toBeCloseTo(0)
  }
  expect(difference('triangle')).toBeCloseTo(0)
  expect(difference('diamond')).toBeCloseTo(0)
})
