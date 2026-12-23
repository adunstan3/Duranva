import { beforeEach, describe, expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

const box = { x: 0, y: 0, width: 10, height: 10 }
let editor: Editor
const names = () => elementsInOrder(editor.getState().scene).map((e) => e.name)

beforeEach(() => {
  editor = new Editor()
  editor.addShape('rectangle', box)
  editor.addShape('ellipse', box)
  editor.addShape('rectangle', box)
})

describe('history', () => {
  it('returns to every earlier state and forward again', () => {
    const states = [editor.getState().scene]
    const step = (action: () => void) => {
      action()
      states.push(editor.getState().scene)
    }
    step(() => editor.moveSelection({ x: 5, y: 5 }))
    step(() => {
      const [first, second] = editor.getState().scene.order
      editor.select([second!, first!])
      editor.deleteSelection()
    })
    step(() => editor.addShape('diamond', box))

    for (const scene of states.toReversed().slice(1)) {
      editor.undo()
      expect(editor.getState().scene).toEqual(scene)
    }
    for (const scene of states.slice(1)) {
      editor.redo()
      expect(editor.getState().scene).toEqual(scene)
    }
    expect(editor.getState().canRedo).toBe(false)
  })

  it('restores deleted shapes at their original depth', () => {
    const order = editor.getState().scene.order
    editor.select([order[1]!])
    editor.deleteSelection()
    expect(names()).toEqual(['Rectangle 1', 'Rectangle 2'])
    editor.undo()
    expect(editor.getState().scene.order).toEqual(order)
  })

  it('drops the redo steps after a new change', () => {
    editor.undo()
    editor.addShape('triangle', box)
    expect(editor.getState().canRedo).toBe(false)
  })

  it('does not record a preview or an empty change', () => {
    const { scene } = editor.getState()
    editor.setPreview({ [scene.order[0]!]: { x: 99 } })
    expect(editor.getState().scene).toBe(scene)
    editor.setPreview({})
    editor.commitPreview()
    for (let i = 0; i < 3; i++) editor.undo()
    expect(editor.getState().canUndo).toBe(false)
  })

  it('deselects shapes that an undo removes', () => {
    editor.selectAll()
    editor.undo()
    expect(editor.getState().selection).toHaveLength(2)
  })
})

it('numbers shapes by kind', () => {
  expect(names()).toEqual(['Rectangle 1', 'Ellipse 1', 'Rectangle 2'])
})
