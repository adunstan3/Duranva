import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { countMatches, replaceMatches } from '../../src/renderer/src/editor/find'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

const any = { matchCase: false }
const bounds = { x: 0, y: 0, width: 100, height: 60 }
const box = {
  ...createElement('rectangle', bounds, 'Rectangle 1'),
  text: 'Alpha to alpha (1.5)',
  data: [{ name: 'Alpha', value: 'ALPHA' }]
}

it('counts text and values, but not field names or the names of shapes', () => {
  expect(countMatches(box, 'alpha', any)).toBe(3)
  expect(countMatches(box, 'alpha', { matchCase: true })).toBe(1)
  expect(countMatches(box, 'rectangle', any)).toBe(0)
  expect(countMatches(box, '', any)).toBe(0)
})

it('takes special characters literally on both sides', () => {
  expect(countMatches(box, '1.5)', any)).toBe(1)
  expect(countMatches(box, '1x5', any)).toBe(0)
  expect(replaceMatches(box, '(1.5)', '$& $1', any).text).toBe('Alpha to alpha $& $1')
})

it('never leaves a page without a title', () => {
  const page = createElement('section', bounds, 'Relay')
  expect(replaceMatches(page, 'relay', '', any)).toEqual({ name: 'Relay' })
})

it('replaces everywhere in one step but leaves locked objects alone', () => {
  const editor = new Editor()
  editor.addText('Relay one')
  editor.addText('Relay two')
  const [first, second] = elementsInOrder(editor.getState().scene)
  editor.toggleFlag('locked', [second!.id])
  expect(editor.replaceText([first!.id, second!.id], 'relay', 'Node', any)).toEqual({ replaced: 1, locked: 1 })
  expect(elementsInOrder(editor.getState().scene).map((e) => e.text)).toEqual(['Node one', 'Relay two'])
  editor.undo()
  expect(elementsInOrder(editor.getState().scene)[0]!.text).toBe('Relay one')
})
