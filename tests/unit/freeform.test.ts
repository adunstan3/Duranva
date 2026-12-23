import { expect, it } from 'vitest'
import { isBox } from '../../src/renderer/src/import/geometry'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { scaledOutline } from '../../src/renderer/src/scene/outline'
import { parseElements } from '../../src/renderer/src/scene/validate'

const curve = 'M0 1C0 0 1 0 1 1Z'
const freeform = { ...createElement('freeform', { x: 10, y: 20, width: 100, height: 50 }), outline: curve }

it('stretches an outline over its box', () => {
  expect(scaledOutline(freeform)).toBe('M10 70C10 20 110 20 110 70Z')
  expect(scaledOutline({ ...freeform, outline: 'M1e-5 -0.5L1 1Z' })).toMatch(/^M10\.0\d+ -5L110 70Z$/)
})

it('keeps outlines from files only if they are plain paths', () => {
  const outlineAfterLoading = (outline: unknown) => parseElements([{ ...freeform, outline }])[0]!.outline
  expect(outlineAfterLoading(curve)).toBe(curve)
  for (const bad of ['"/><script>', 'L1 1', 'M0 0A1 1 0 0 1 1 1', 7]) expect(outlineAfterLoading(bad)).toBe('')
})

it('recognises plain boxes, which import as rectangles', () => {
  expect(isBox('M0 0L1 0L1 1L0 1L0 0Z')).toBe(true)
  expect(isBox('M0 0L1 0L0.5 1L0 1Z')).toBe(false)
  expect(isBox(curve)).toBe(false)
})
