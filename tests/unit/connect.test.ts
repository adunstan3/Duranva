import { expect, it } from 'vitest'
import { connect } from '../../src/renderer/src/arrows/connect'
import { Editor } from '../../src/renderer/src/editor/editor'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

const box = { ...createElement('rectangle', { x: 0, y: 0, width: 100, height: 60 }, 'Rectangle 1'), text: 'Relay' }

it('puts a blank copy beside the shape and joins the facing sides', () => {
  const { copy, arrow } = connect(box, 1, null)
  expect(copy).toMatchObject({ x: 180, y: 0, width: 100, height: 60, text: '' })
  expect(arrow.points).toEqual([{ x: 100, y: 30 }, { x: 180, y: 30 }])
  expect(connect(box, 0, null).copy).toMatchObject({ x: 0, y: -140 })
})

it('joins the nearest side when the copy is dragged elsewhere', () => {
  const { copy, arrow } = connect(box, 1, { x: 50, y: 400 })
  expect(copy!.y).toBe(370)
  expect(arrow.points.at(-1)).toEqual({ x: 50, y: 370 })
})

it('adds both parts as one step, still joined', () => {
  const editor = new Editor()
  editor.addShape('rectangle', box)
  editor.addConnection(connect(elementsInOrder(editor.getState().scene)[0]!, 1, null))
  const [, copy, arrow] = elementsInOrder(editor.getState().scene)
  expect(copy!.name).toBe('Rectangle 2')
  expect(arrow!.endAttachment!.id).toBe(copy!.id)
  expect(editor.getState().selection).toEqual([copy!.id])
  editor.undo()
  expect(editor.getState().scene.order).toHaveLength(1)
})
