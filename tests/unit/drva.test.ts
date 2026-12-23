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
