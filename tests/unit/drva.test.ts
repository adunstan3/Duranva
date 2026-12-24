import { strToU8, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { decodeDrawing, encodeDrawing } from '../../src/renderer/src/document/drva'
import { Editor } from '../../src/renderer/src/editor/editor'

const file = (content: unknown) => zipSync({ 'document.json': strToU8(JSON.stringify(content)) })

it('reads back exactly what it wrote', () => {
  const editor = new Editor()
  editor.addShape('rectangle', { x: 1.5, y: -2, width: 10, height: 20 })
  editor.addShape('ellipse', { x: 0, y: 0, width: 10, height: 20 })
  editor.selectAll()
  editor.groupSelection()
  editor.styleSelection({ fill: '#ABCDEF', strokeStyle: 'dotted' })
  const { scene } = editor.getState()
  expect(decodeDrawing(encodeDrawing(scene))).toEqual(scene)
})

it('explains files it cannot read', () => {
  expect(() => decodeDrawing(strToU8('hello'))).toThrow('damaged')
  expect(() => decodeDrawing(zipSync({ 'other.txt': strToU8('x') }))).toThrow('damaged')
  expect(() => decodeDrawing(file({ format: 'other', version: 1 }))).toThrow('damaged')
  expect(() => decodeDrawing(file({ format: 'duranva', version: 99 }))).toThrow('newer version')
})

it('gives everything in a drawing from before classifications the same as in a new one', () => {
  const editor = new Editor()
  editor.addShape('rectangle', { x: 0, y: 0, width: 10, height: 20 })
  const { scene } = editor.getState()
  const elements = scene.order.map((id) => ({ ...scene.elements[id], marking: undefined }))
  const read = decodeDrawing(file({ format: 'duranva', version: 1, elements, settings: {} }))
  expect(read.elements[scene.order[0]!]).toStrictEqual(scene.elements[scene.order[0]!])
})
