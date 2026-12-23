import { afterEach, expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { setOnline } from '../../src/renderer/src/editor/connection'
import { Editor } from '../../src/renderer/src/editor/editor'
import { pageTargets, pictureTarget } from '../../src/renderer/src/export/targets'
import { isHigher, markableSections, markingOf, markingsInOrder, moveCustom, parseCustomMarkings, withCustom } from '../../src/renderer/src/scene/marking'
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

afterEach(() => void setOnline(false))

it('knows which classification is higher', () => {
  const ordered = [...markings.slice(0, -1), other('SECRET//NOFORN'), markings.at(-1)!, other('TOP SECRET//SI')]
  expect(markings.map((m) => m.text)).toEqual(['UNCLASSIFIED', 'CUI', 'SECRET', 'SECRET//REL TO USA, FVEY', 'TOP SECRET'])
  ordered.forEach((a, i) => ordered.forEach((b, j) => expect(isHigher(a, b), `${a.text} above ${b.text}`).toBe(i > j)))
  expect(isHigher(unclassified, null)).toBe(true)
  expect(isHigher(other('FOR ALPHA'), other('FOR BRAVO'))).toBe(false)
})

it('raises the drawing with a section only after asking, and sections that match it follow', () => {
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
  expect(shown(editor)).toEqual(['SECRET', 'SECRET', 'SECRET'])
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
  expect(shown(editor)).toEqual(['SECRET', 'SECRET', 'SECRET'])
  editor.chooseMarking(unclassified, second)
  editor.chooseMarking(cui, null)
  expect(shown(editor)).toEqual(['CUI', 'CUI', 'UNCLASSIFIED'])
  // Back to matching, it changes along again.
  editor.matchMarking(second)
  expect(shown(editor)).toEqual(['CUI', 'CUI', 'CUI'])
  editor.chooseMarking(unclassified, null)
  expect(shown(editor)).toEqual(['UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED'])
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
  expect(shown(target)).toEqual(['SECRET', 'SECRET', 'SECRET', 'SECRET'])
  target.undo()
  expect(shown(target)).toEqual(['UNCLASSIFIED', 'UNCLASSIFIED', 'UNCLASSIFIED'])
})

it('exports each section with its own classification', () => {
  const { editor, first, second } = withSections()
  editor.chooseMarking(unclassified, first)
  editor.chooseMarking(secret, second)
  editor.confirmMarking()
  const { scene } = editor.getState()
  expect(pageTargets(scene).map((page) => page.marking?.text)).toEqual(['UNCLASSIFIED', 'SECRET'])
  expect(pageTargets(scene, undefined, false, false).map((page) => page.marking)).toEqual([null, null])
  expect(pictureTarget(scene, 'One', [first])!.marking).toEqual(unclassified)
  expect(pictureTarget(scene, 'All')!.marking).toEqual(secret)
})

it('puts custom classifications below only TOP SECRET, until they are moved', () => {
  const texts = (custom: Parameters<typeof markingsInOrder>[0]) => markingsInOrder(custom).map((m) => m.text)
  let custom = withCustom(withCustom([], other('ALPHA')), other('BRAVO'))
  expect(texts(custom)).toEqual(['UNCLASSIFIED', 'CUI', 'SECRET', 'SECRET//REL TO USA, FVEY', 'ALPHA', 'BRAVO', 'TOP SECRET'])
  expect(isHigher(other('BRAVO'), other('ALPHA'), custom)).toBe(true)
  expect(isHigher(other('BRAVO'), markings.at(-1)!, custom)).toBe(false)

  custom = moveCustom(custom, other('BRAVO'), other('ALPHA'), 'below')
  expect(isHigher(other('BRAVO'), other('ALPHA'), custom)).toBe(false)
  custom = moveCustom(custom, other('BRAVO'), cui, 'below')
  custom = moveCustom(custom, other('ALPHA'), markings.at(-1)!, 'above')
  expect(texts(custom)).toEqual(['UNCLASSIFIED', 'BRAVO', 'CUI', 'SECRET', 'SECRET//REL TO USA, FVEY', 'TOP SECRET', 'ALPHA'])
  expect(isHigher(cui, other('BRAVO'), custom)).toBe(true)
  // The provided ones stay put.
  expect(moveCustom(custom, cui, secret, 'above')).toEqual(custom)
  expect(texts(moveCustom(custom, other('BRAVO'), unclassified, 'below'))[0]).toBe('BRAVO')

  // The same words are the same classification.
  expect(withCustom(custom, { text: 'bravo', colour: '#111111' })).toHaveLength(2)
  // Always in capitals, also when it was saved before that.
  expect(withCustom([], { text: ' Company only ', colour: '#111111' })[0]!.text).toBe('COMPANY ONLY')
  expect(parseCustomMarkings([{ text: 'Company only', colour: '#111111', after: 'CUI' }])[0]!.text).toBe('COMPANY ONLY')
  expect(withCustom(custom, { text: 'secret', colour: '#111111' })).toEqual(custom)
  expect(parseCustomMarkings(JSON.parse(JSON.stringify(custom)))).toEqual(custom)
  expect(parseCustomMarkings([null, { text: 'CUI', colour: '#111111' }, { text: 'A', colour: 'red' }, { text: 'B', colour: '#111111', after: 'x' }, { text: 'b', colour: '#111111' }])).toEqual([
    { text: 'B', colour: '#111111', after: 'SECRET//REL TO USA, FVEY' }
  ])
})

it('waits for the user before bringing in a sensitive classification while online', () => {
  setOnline(true)
  const { editor, first, second } = withSections()
  const isWaiting = () => editor.getState().dialog === 'online'
  editor.chooseMarking(cui, null)
  expect(isWaiting()).toBe(false)
  editor.chooseMarking(secret, null)
  expect(isWaiting()).toBe(true)
  expect(shown(editor)).toEqual(['CUI', 'CUI', 'CUI'])
  editor.openDialog(null)
  editor.commitHeld()
  expect(shown(editor)).toEqual(['CUI', 'CUI', 'CUI'])

  editor.chooseMarking(secret, null)
  editor.commitHeld()
  expect(shown(editor)).toEqual(['SECRET', 'SECRET', 'SECRET'])
  // It's known by now, and undoing or redoing never asks.
  editor.chooseMarking(secret, first)
  expect(isWaiting()).toBe(false)
  editor.undo()
  editor.undo()
  expect(shown(editor)).toEqual(['CUI', 'CUI', 'CUI'])
  editor.redo()
  expect(isWaiting()).toBe(false)
  editor.undo()

  // The user's own could be anything.
  editor.chooseMarking(other('COMPANY'), null)
  expect(isWaiting()).toBe(true)
  editor.openDialog(null)
  // Raising the drawing only asks once, if the first question mentions it.
  editor.chooseMarking(secret, second)
  editor.confirmMarking(true)
  expect(isWaiting()).toBe(false)
  expect(shown(editor)).toEqual(['SECRET', 'SECRET', 'SECRET'])
})

it('also waits when a paste or an older version brings one in', () => {
  const { editor, first } = withSections()
  editor.chooseMarking(secret, first)
  editor.confirmMarking()
  const copied = editor.getState().scene.elements[first]!
  editor.saveVersion('Secret one')
  const { versions } = editor.getState().scene.settings
  setOnline(true)

  const target = new Editor()
  target.paste([copied], { x: 0, y: 0 })
  expect(target.getState()).toMatchObject({ dialog: 'online', scene: { order: [] } })
  target.commitHeld()
  expect(shown(target)).toEqual(['SECRET', 'SECRET'])

  const later = new Editor()
  later.changeSettings({ versions })
  expect(later.restoreVersion(versions[0]!.id)).toBe(false)
  expect(shown(later)).toEqual(['UNCLASSIFIED'])
  later.commitHeld()
  expect(shown(later)).toEqual(['SECRET', 'SECRET', 'SECRET'])
})
