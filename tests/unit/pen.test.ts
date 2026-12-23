import { expect, it } from 'vitest'
import { strokeElement, thin } from '../../src/renderer/src/canvas/pen'
import { scaledOutline } from '../../src/renderer/src/scene/outline'
import { parseElements } from '../../src/renderer/src/scene/validate'

const pen = { stroke: '#D32F2F', strokeWidth: 4 }

it('drops points along a straight line but keeps corners', () => {
  const line = Array.from({ length: 50 }, (_, i) => ({ x: i, y: 0 }))
  const corner = Array.from({ length: 50 }, (_, i) => ({ x: 49, y: i }))
  expect(thin([...line, ...corner], 0.5)).toEqual([{ x: 0, y: 0 }, { x: 49, y: 0 }, { x: 49, y: 49 }])
})

it('makes a line that starts and ends where the pen did', () => {
  const stroke = strokeElement([{ x: 10, y: 20 }, { x: 60, y: 90 }, { x: 110, y: 20 }], 'pen', pen, 0.5)
  expect(stroke).toMatchObject({ kind: 'freeform', x: 10, y: 20, width: 100, height: 70, fill: 'transparent', opacity: 1, ...pen })
  expect(scaledOutline(stroke)).toBe('M10 20Q60 90 110 20')
  expect(parseElements([stroke])).toHaveLength(1)
})

it('copes with dots and perfectly straight lines', () => {
  expect(scaledOutline(strokeElement([{ x: 5, y: 5 }], 'pen', pen, 0.5))).toBe('M5 5L5.01 5')
  const flat = strokeElement([{ x: 0, y: 7 }, { x: 80, y: 7 }], 'highlighter', pen, 0.5)
  expect(flat).toMatchObject({ height: 1, opacity: 0.4 })
  expect(scaledOutline(flat)).toBe('M0 7L80 7')
})

it('remembers which lines are highlights, also in drawings from before that was saved', () => {
  const line = [{ x: 0, y: 0 }, { x: 80, y: 40 }]
  const highlight = strokeElement(line, 'highlighter', pen, 0.5)
  expect(parseElements([highlight])[0]!.isHighlight).toBe(true)
  expect(parseElements([strokeElement(line, 'pen', pen, 0.5)])[0]!.isHighlight).toBe(false)
  const old: Record<string, unknown> = { ...highlight }
  delete old.isHighlight
  expect(parseElements([{ ...old, name: 'Highlight 3' }])[0]!.isHighlight).toBe(true)
  expect(parseElements([{ ...old, name: 'Drawing 3' }])[0]!.isHighlight).toBe(false)
})
