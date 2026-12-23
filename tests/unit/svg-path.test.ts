import { expect, it } from 'vitest'
import { boundsOfPath, readPath } from '../../src/renderer/src/import/svgPath'

const ends = (d: string) => readPath(d).map(({ type, points }) => [type, ...points.slice(-1).flatMap((p) => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100])])

it('reads relative and shortened commands', () => {
  expect(ends('m10-20 5,5h10V0z l1 1')).toEqual([['M', 10, -20], ['L', 15, -15], ['L', 25, -15], ['L', 25, 0], ['Z'], ['L', 11, -19]])
  expect(ends('M0 0C1 1 2 1 3 0s2-1 3 0q1 2 2 0t2 0')).toEqual([['M', 0, 0], ['C', 3, 0], ['C', 6, 0], ['C', 8, 0], ['C', 10, 0]])
  const smooth = readPath('M0 0C1 1 2 1 3 0S5 -1 6 0')[2]!
  expect(smooth.points[0]).toEqual({ x: 4, y: -1 })
})

it('turns arcs into curves, even with squashed flags', () => {
  const { x, y, width, height } = boundsOfPath(readPath('M0 50a50 50 0 1150 50a50 50 0 01-50-50z'))
  expect([x, y, width, height].map(Math.round)).toEqual([0, 0, 100, 100])
})

it('stops at mistakes instead of failing', () => {
  expect(readPath('L 5 5')).toEqual([])
  expect(ends('M1 1 L 2')).toEqual([['M', 1, 1]])
  expect(readPath('')).toEqual([])
})
