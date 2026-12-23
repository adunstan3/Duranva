import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { itemFrom } from '../../src/renderer/src/library/ownItems'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

function twoSymbols(): Editor {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.addSymbol('antenna/loop', { x: 300, y: 0 })
  editor.selectAll()
  return editor
}

it('wraps several things in one named group', () => {
  const { scene, selection } = twoSymbols().getState()
  const elements = elementsInOrder(itemFrom(scene, selection, 'Mast'))
  expect(elements.map((e) => e.name)).toEqual(['Mast', 'Yagi 1', 'Loop 1'])
  expect(elements[1]!.parent).toBe(elements[0]!.id)
})

it('renames a single thing without another group, and leaves the drawing alone', () => {
  const editor = twoSymbols()
  editor.groupSelection()
  const { scene, selection } = editor.getState()
  const elements = elementsInOrder(itemFrom(scene, selection, 'Mast'))
  expect(elements.filter((e) => e.kind === 'group').map((e) => e.name)).toEqual(['Mast'])
  expect(editor.getState().scene).toBe(scene)
})

it('adds copies centred on a point, as one step', () => {
  const editor = twoSymbols()
  const { scene, selection } = editor.getState()
  const item = elementsInOrder(itemFrom(scene, selection, 'Mast'))
  const fresh = new Editor()
  fresh.addCopies(item, { x: 1000, y: 500 })
  const added = elementsInOrder(fresh.getState().scene)
  expect(added.map((e) => e.name)).toContain('Mast')
  const symbols = added.filter((e) => e.kind === 'symbol')
  // Copies move by whole pixels.
  expect((symbols[0]!.x + symbols[1]!.x + symbols[1]!.width) / 2).toBeCloseTo(1000, 0)
  fresh.undo()
  expect(fresh.getState().scene.order).toHaveLength(0)
})
