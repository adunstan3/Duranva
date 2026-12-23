import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { pageTargets, pictureTarget } from '../../src/renderer/src/export/targets'
import { mastersIn } from '../../src/renderer/src/scene/masters'

function twoPages(): Editor {
  const editor = new Editor()
  editor.addPage('slide')
  editor.addPage('slide')
  editor.addMaster()
  return editor
}
const words = (editor: Editor) => pageTargets(editor.getState().scene).map((page) => page.elements.flatMap((e) => (e.text ? [e.text] : [])))

it('fills in titles and page numbers on every page, and is not a page itself', () => {
  const editor = twoPages()
  expect(words(editor)).toEqual([['Section 1', '1 / 2'], ['Section 2', '2 / 2']])
  editor.addPage('slide')
  expect(words(editor)[2]).toEqual(['Section 3', '3 / 3'])
  expect(words({ getState: () => ({ scene: decodeDrawing(encodeDrawing(editor.getState().scene)) }) } as Editor)[0]).toEqual(['Section 1', '1 / 3'])
})

it('places the contents where the page is', () => {
  const { scene } = twoPages().getState()
  const [first, second] = pageTargets(scene)
  const [a, b] = [first!, second!].map(({ bounds, elements }) => elements[1]!.x - bounds.x)
  expect(a).toBe(b)
  expect(pictureTarget(scene, 'All')!.elements.some((e) => e.isMaster)).toBe(false)
})

it('goes back to plain pages when the master is removed, in one step', () => {
  const editor = twoPages()
  editor.select([mastersIn(editor.getState().scene)[0]!.id])
  editor.deleteSelection()
  expect(words(editor)).toEqual([[], []])
  editor.undo()
  expect(words(editor)[0]).toEqual(['Section 1', '1 / 2'])
  editor.undo()
  expect(mastersIn(editor.getState().scene)).toHaveLength(0)
})
