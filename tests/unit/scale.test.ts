import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { formatDistance, labelled } from '../../src/renderer/src/scene/labels'
import { parseSettings } from '../../src/renderer/src/scene/settings'

const scale = { perPixel: 0.05, unit: 'km' } as const

it('turns pixels into real distances', () => {
  expect(formatDistance(100, scale)).toBe('5 km')
  expect(formatDistance(51, scale)).toBe('2.55 km')
  expect(formatDistance(100_000, scale)).toBe('5,000 km')
})

it('writes the length on an arrow only when asked, and only with a scale', () => {
  const path = [{ x: 0, y: 0 }, { x: 30, y: 40 }]
  const arrow = { ...createElement('arrow', { x: 0, y: 0, width: 30, height: 40 }, 'Arrow 1'), path, text: 'Link' }
  expect(labelled(arrow, { scale }).text).toBe('Link')
  expect(labelled({ ...arrow, showDistance: true }, { scale }).text).toBe('Link\n2.5 km')
  expect(labelled({ ...arrow, showDistance: true }, { scale: null }).text).toBe('Link')
})

it('keeps a sensible scale from a file and drops anything else', () => {
  expect(parseSettings({ scale }).scale).toEqual(scale)
  for (const bad of [{ perPixel: 0, unit: 'km' }, { perPixel: 1, unit: 'toString' }, { perPixel: '1', unit: 'km' }, 5]) {
    expect(parseSettings({ scale: bad }).scale).toBeNull()
  }
})

it('puts a picture at the back and locks it as a background', () => {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.addSymbol('antenna/loop', { x: 0, y: 0 })
  const [, id] = editor.getState().scene.order
  editor.useAsBackground()
  const { scene } = editor.getState()
  expect(scene.order[0]).toBe(id)
  expect(scene.elements[id!]!.locked).toBe(true)
  editor.undo()
  expect(editor.getState().scene.elements[id!]!.locked).toBe(false)
})
