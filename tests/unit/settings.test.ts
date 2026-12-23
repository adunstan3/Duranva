import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { pageTargets, pictureTarget } from '../../src/renderer/src/export/targets'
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
  editor.addPage('slide')
  editor.changeSettings({ marking: null })
  const plain = pictureTarget(editor.getState().scene, 'All')!
  editor.changeSettings({ marking: secret })
  const { scene } = editor.getState()
  const marked = pictureTarget(scene, 'All')!
  expect(marked.marking).toEqual(secret)
  expect(marked.bounds.y).toBeLessThan(plain.bounds.y)
  expect(marked.bounds.height).toBeGreaterThan(plain.bounds.height)
  // Pages keep their size, so slides still fit the screen.
  expect(pageTargets(scene)[0]).toMatchObject({ marking: secret, bounds: { width: 1280, height: 720 } })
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
