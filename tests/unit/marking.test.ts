import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { pageTargets, pictureTarget } from '../../src/renderer/src/export/targets'
import { isHigher, markableSections, markingOf } from '../../src/renderer/src/scene/marking'
import { markings } from '../../src/renderer/src/scene/settings'

const [unclassified, cui, secret] = markings as [(typeof markings)[0], (typeof markings)[0], (typeof markings)[0]]
const other = (text: string) => ({ text, colour: '#084A79' })

function withSections(): { editor: Editor; first: string; second: string } {
  const editor = new Editor()
  editor.addPage('slide')
  editor.addPage('slide')
  const [first, second] = markableSections(editor.getState().scene).map((e) => e.id)
  return { editor, first: first!, second: second! }
}
/** What the drawing shows, followed by its sections. */
const shown = (editor: Editor) => {
  const { scene } = editor.getState()
  return [scene.settings.marking?.text, ...markableSections(scene).map((e) => markingOf(e, scene.settings)?.text)]
}

it('knows which classification is higher', () => {
  const ordered = [unclassified, other('COMPANY PROPRIETARY'), cui, other('Confidential'), secret, other('SECRET//NOFORN'), markings[3]!]
  ordered.forEach((a, i) => ordered.forEach((b, j) => expect(isHigher(a, b), `${a.text} above ${b.text}`).toBe(i > j)))
  expect(isHigher(unclassified, null)).toBe(true)
  expect(isHigher(other('FOR ALPHA'), other('FOR BRAVO'))).toBe(false)
})

it('raises the drawing with a section only after asking, and leaves other sections as they were', () => {
  const { editor, first, second } = withSections()
  editor.chooseMarking(secret, second)
  expect(editor.getState().dialog).toBe('marking-change')
  expect(shown(editor)).toEqual(['UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED'])
  editor.openDialog(null)
  editor.confirmMarking()
  expect(shown(editor)).toEqual(['UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED'])

  editor.chooseMarking(secret, second)
  editor.confirmMarking()
  expect(editor.getState().dialog).toBeNull()
  expect(shown(editor)).toEqual(['SECRET', 'UNCLASSIFIED', 'SECRET'])
  editor.undo()
  expect(shown(editor)).toEqual(['UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED'])
  editor.redo()

  // Up to that of the drawing, there's nothing to ask.
  editor.chooseMarking(cui, first)
  expect(editor.getState().dialog).toBeNull()
  expect(shown(editor)).toEqual(['SECRET', 'CUI', 'SECRET'])
  expect(shown(Object.assign(new Editor(), { state: { ...editor.getState(), scene: decodeDrawing(encodeDrawing(editor.getState().scene)) } }))).toEqual(['SECRET', 'CUI', 'SECRET'])
})

it('never lets the drawing be lower than a section', () => {
  const { editor, second } = withSections()
  editor.chooseMarking(secret, second)
  editor.confirmMarking()
  editor.chooseMarking(cui, null)
  expect(editor.getState().dialog).toBe('marking-change')
  editor.confirmMarking()
  expect(shown(editor)).toEqual(['SECRET', 'UNCLASSIFIED', 'SECRET'])
  editor.chooseMarking(unclassified, second)
  editor.chooseMarking(cui, null)
  expect(shown(editor)).toEqual(['CUI', 'UNCLASSIFIED', 'UNCLASSIFIED'])
})

it('sections without their own classification follow the drawing', () => {
  const { editor } = withSections()
  editor.chooseMarking(secret, null)
  expect(shown(editor)).toEqual(['SECRET', 'SECRET', 'SECRET'])
})

it('raises a drawing that a higher section is pasted into', () => {
  const { editor, second } = withSections()
  editor.chooseMarking(secret, second)
  editor.confirmMarking()
  const target = withSections().editor
  target.addCopies([editor.getState().scene.elements[second]!])
  expect(shown(target)).toEqual(['SECRET', 'UNCLASSIFIED', 'UNCLASSIFIED', 'SECRET'])
  target.undo()
  expect(shown(target)).toEqual(['UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED'])
})

it('exports each section with its own classification', () => {
  const { editor, first, second } = withSections()
  editor.chooseMarking(secret, second)
  editor.confirmMarking()
  const { scene } = editor.getState()
  expect(pageTargets(scene).map((page) => page.marking?.text)).toEqual(['UNCLASSIFIED', 'SECRET'])
  expect(pageTargets(scene, undefined, false, false).map((page) => page.marking)).toEqual([null, null])
  expect(pictureTarget(scene, 'One', [first])!.marking).toEqual(unclassified)
  expect(pictureTarget(scene, 'All')!.marking).toEqual(secret)
})
