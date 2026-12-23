import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { elementsInOrder } from '../../src/renderer/src/scene/model'
import { pageTargets, pictureTarget } from '../../src/renderer/src/export/targets'
import { markingBands } from '../../src/renderer/src/text/marking'
import { markings, parseSettings, readableOn } from '../../src/renderer/src/scene/settings'

const secret = markings.find((m) => m.text === 'SECRET')!
const unclassified = markings.find((m) => m.text === 'UNCLASSIFIED')!

it('saves, undoes and redoes the classification with the drawing', () => {
  const editor = new Editor()
  editor.changeSettings({ marking: secret })
  expect(decodeDrawing(encodeDrawing(editor.getState().scene)).settings.marking).toEqual(secret)
  editor.undo()
  expect(editor.getState().scene.settings.marking).toEqual(unclassified)
  editor.redo()
  expect(editor.getState().scene.settings.marking).toEqual(secret)
})

it('marks every export, and leaves room for the bands around a picture', () => {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.changeSettings({ marking: null })
  const plain = pictureTarget(editor.getState().scene, 'All')!
  editor.changeSettings({ marking: secret })
  const { scene } = editor.getState()
  const marked = pictureTarget(scene, 'All')!
  expect(marked.marking).toEqual(secret)
  expect(marked.bounds.y).toBeLessThan(plain.bounds.y)
  expect(marked.bounds.height).toBeGreaterThan(plain.bounds.height)
  // Pages keep their size, so slides still fit the screen.
  editor.addPage('slide')
  expect(pageTargets(editor.getState().scene)[0]).toMatchObject({ marking: secret, bounds: { width: 1280, height: 720 } })
})

it('keeps the shape of a section, with the bands inside it', () => {
  const editor = new Editor()
  editor.changeSettings({ marking: secret })
  editor.addPage('slide')
  const page = elementsInOrder(editor.getState().scene)[0]!
  const { x, y } = page
  const size = { x, y, width: 1280, height: 720 }
  editor.addSymbol('antenna/yagi', { x: x + 300, y: y + 300 })
  const { scene } = editor.getState()
  expect(pictureTarget(scene, 'All')!.bounds).toEqual(size)
  expect(pictureTarget(scene, 'Both', scene.order)!.bounds).toEqual(size)
  const { bands } = markingBands(secret, size)
  expect(bands[0]!.y).toBe(y)
  expect(bands[1]!.y + bands[1]!.height).toBeCloseTo(y + 720)
})

it('ignores damaged settings', () => {
  for (const bad of [null, 'x', { marking: { text: 5 } }, { marking: { text: 'A', colour: 'url(x)' } }, { marking: { text: ' ', colour: '#000000' } }]) {
    expect(parseSettings(bad).marking).toBeNull()
  }
})

it('picks readable text for each band', () => {
  expect(markings.map((m) => readableOn(m.colour))).toEqual(['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#000000'])
})

it('starts new drawings as unclassified, but never guesses for one that was saved without a marking', () => {
  const editor = new Editor()
  expect(editor.getState().scene.settings.marking).toEqual(unclassified)
  editor.changeSettings({ marking: null })
  expect(decodeDrawing(encodeDrawing(editor.getState().scene)).settings.marking).toBeNull()
})

it('keeps the marking when going back to a version without one', () => {
  const editor = new Editor()
  editor.changeSettings({ marking: null })
  editor.saveVersion('Old')
  editor.changeSettings({ marking: secret })
  editor.restoreVersion(editor.getState().scene.settings.versions[0]!.id)
  expect(editor.getState().scene.settings.marking).toEqual(secret)
})
