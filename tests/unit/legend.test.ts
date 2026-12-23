import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

const names = (editor: Editor) =>
  elementsInOrder(editor.getState().scene)
    .filter((e) => e.kind === 'text')
    .map((e) => e.text)

it('lists each kind of symbol once and updates in place', () => {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.addSymbol('antenna/yagi', { x: 200, y: 0 })
  expect(editor.addLegend()).toBe(true)
  expect(names(editor)).toEqual(['Legend', 'Yagi'])
  editor.addSymbol('antenna/loop', { x: 400, y: 0 })
  editor.addLegend()
  expect(names(editor)).toEqual(['Legend', 'Loop', 'Yagi'])
  const groups = elementsInOrder(editor.getState().scene).filter((e) => e.kind === 'group')
  expect(groups).toHaveLength(1)
  editor.undo()
  expect(names(editor)).toEqual(['Legend', 'Yagi'])
})

it('does nothing when there is nothing to explain', () => {
  const editor = new Editor()
  expect(editor.addLegend()).toBe(false)
  expect(editor.getState().scene.order).toHaveLength(0)
})
