import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { elementsInOrder } from '../../src/renderer/src/scene/model'
import { markings } from '../../src/renderer/src/scene/settings'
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

it('deletes higher versions when the drawing is lowered, after asking', () => {
  const [unclassified, cui, secret] = markings
  const editor = new Editor()
  const now = () => [editor.getState().scene.settings.marking?.text, ...editor.getState().scene.settings.versions.map((v) => v.name)]
  editor.saveVersion('Open')
  editor.chooseMarking(secret!, null)
  editor.saveVersion('Closed')
  editor.chooseMarking(cui!, null)
  expect(editor.getState().dialog).toBe('marking-change')
  expect(now()).toEqual(['SECRET', 'Open', 'Closed'])
  editor.confirmLowering()
  expect(now()).toEqual(['CUI', 'Open'])
  editor.undo()
  expect(now()).toEqual(['SECRET', 'Open', 'Closed'])

  // Going back keeps how it was in the file, so that doesn't lower it either.
  editor.restoreVersion(editor.getState().scene.settings.versions[0]!.id)
  expect(now()).toEqual(['SECRET', 'Open', 'Closed', 'Before going back to Open'])
  editor.chooseMarking(unclassified!, null)
  editor.confirmLowering()
  expect(now()).toEqual(['UNCLASSIFIED', 'Open'])
})
