import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { labelled } from '../../src/renderer/src/scene/labels'

const data = [
  { name: 'Frequency', value: '225 MHz' },
  { name: '', value: 'Backup' },
  { name: '', value: '' }
]

it('adds data to the text only when it should show', () => {
  const box = { ...createElement('rectangle', { x: 0, y: 0, width: 100, height: 50 }, 'Box'), text: 'Relay', data }
  expect(labelled(box, { scale: null })).toBe(box)
  expect(labelled({ ...box, showData: true }, { scale: null }).text).toBe('Relay\nFrequency: 225 MHz\nBackup')
})

it('saves data with the drawing', () => {
  const editor = new Editor()
  editor.addSymbol('antenna/yagi', { x: 0, y: 0 })
  editor.styleSelection({ data })
  const { scene } = decodeWith(editor)
  expect(scene.elements[scene.order[0]!]!.data).toEqual(data)
})

const decodeWith = (editor: Editor) => ({ scene: decodeDrawing(encodeDrawing(editor.getState().scene)) })
