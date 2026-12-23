import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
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
