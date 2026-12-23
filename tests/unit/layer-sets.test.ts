import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { pictureTarget } from '../../src/renderer/src/export/targets'
import { visibleElements } from '../../src/renderer/src/scene/tree'

function withSet(): { editor: Editor; set: string } {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.addSymbol('antenna/loop', { x: 300, y: 0 })
  editor.addLayerSet()
  return { editor, set: editor.getState().scene.settings.layerSets[0]!.id }
}
const seen = (editor: Editor) => visibleElements(editor.getState().scene).map((e) => e.name)

it('hides a set everywhere, including exports and after saving', () => {
  const { editor, set } = withSet()
  editor.changeLayerSet(set, { hidden: true, name: 'Threat' })
  expect(seen(editor)).toEqual(['Yagi 1'])
  expect(pictureTarget(editor.getState().scene, 'All')!.elements).toHaveLength(1)
  const reopened = decodeDrawing(encodeDrawing(editor.getState().scene))
  expect(visibleElements(reopened).map((e) => e.name)).toEqual(['Yagi 1'])
  expect(reopened.settings.layerSets[0]!.name).toBe('Threat')
})

it('keeps the objects when a set is removed, and can undo it', () => {
  const { editor, set } = withSet()
  editor.changeLayerSet(set, { hidden: true })
  editor.removeLayerSet(set)
  expect(seen(editor)).toEqual(['Yagi 1', 'Loop 1'])
  editor.undo()
  expect(seen(editor)).toEqual(['Yagi 1'])
})

it('hides everything inside a group that is in a hidden set', () => {
  const { editor, set } = withSet()
  editor.selectAll()
  editor.groupSelection()
  editor.putInLayerSet(set)
  editor.changeLayerSet(set, { hidden: true })
  expect(seen(editor)).toEqual([])
})
