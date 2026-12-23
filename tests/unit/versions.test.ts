import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { elementsInOrder } from '../../src/renderer/src/scene/model'
import { parseVersions } from '../../src/renderer/src/scene/versions'

const names = (editor: Editor) => elementsInOrder(editor.getState().scene).map((e) => e.name)

it('goes back to a saved version, even after the file was closed', () => {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.saveVersion('First')
  editor.addSymbol('antenna/loop', { x: 300, y: 0 })

  const reopened = new Editor()
  reopened.load(decodeDrawing(encodeDrawing(editor.getState().scene)))
  const [first] = reopened.getState().scene.settings.versions
  reopened.restoreVersion(first!.id)
  expect(names(reopened)).toEqual(['Yagi 1'])

  // The state before is kept, and undo also goes back to it.
  const { versions } = reopened.getState().scene.settings
  expect(versions.map((v) => v.name)).toEqual(['First', 'Before going back to First'])
  reopened.undo()
  expect(names(reopened)).toEqual(['Yagi 1', 'Loop 1'])
  reopened.redo()
  reopened.restoreVersion(versions[1]!.id)
  expect(names(reopened)).toEqual(['Yagi 1', 'Loop 1'])
})

it('drops versions that make no sense', () => {
  expect(parseVersions([null, { id: 'a' }, { id: 'b', name: 'B', time: 'x' }, { id: 'c', name: 'C', time: 1 }]).map((v) => v.id)).toEqual(['c'])
})
