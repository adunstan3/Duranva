import { beforeEach, describe, expect, it } from 'vitest'
import { rulerStep } from '../../src/renderer/src/editor/camera'
import { Editor } from '../../src/renderer/src/editor/editor'
import { snapMove, snapResize, squareNudge } from '../../src/renderer/src/editor/snapping'
import { elementsInOrder } from '../../src/renderer/src/scene/model'

let editor: Editor
const boxes = () =>
  elementsInOrder(editor.getState().scene)
    .filter((e) => e.kind !== 'group')
    .map(({ x, y }) => [x, y])

beforeEach(() => {
  editor = new Editor()
  editor.addShape('rectangle', { x: 0, y: 0, width: 100, height: 50 })
  editor.addShape('rectangle', { x: 120, y: 30, width: 50, height: 50 })
  editor.addShape('rectangle', { x: 400, y: 100, width: 100, height: 100 })
  editor.selectAll()
})

describe('aligning', () => {
  it('lines up edges and middles', () => {
    editor.alignSelection('right')
    expect(boxes()).toEqual([[400, 0], [450, 30], [400, 100]])
    editor.undo()
    editor.alignSelection('middle')
    expect(boxes()).toEqual([[0, 75], [120, 75], [400, 50]])
  })

  it('spaces things evenly, counting a group as one', () => {
    editor.distributeSelection('horizontal')
    expect(boxes()).toEqual([[0, 0], [225, 30], [400, 100]])
    editor.undo()
    const { order } = editor.getState().scene
    editor.addShape('ellipse', { x: 800, y: 0, width: 100, height: 100 })
    const last = editor.getState().selection[0]!
    editor.select(order.slice(0, 2))
    editor.groupSelection()
    editor.select([...editor.getState().selection, order[2]!, last])
    editor.distributeSelection('horizontal')
    // The group is 170 wide, so 530 is left over for two gaps.
    expect(boxes()).toEqual([[0, 0], [120, 30], [435, 100], [800, 0]])
  })
})

describe('snapping', () => {
  const target = { x: 200, y: 200, width: 100, height: 100 }

  it('lines up with the nearest edge or middle, and says where', () => {
    const { nudge, guides } = snapMove({ x: 203, y: 50, width: 40, height: 40 }, [target], 6)
    expect(nudge).toEqual({ x: -3, y: 0 })
    expect(guides).toEqual([{ axis: 'x', at: 200, from: 50, to: 300 }])
    expect(snapMove({ x: 220, y: 50, width: 43, height: 40 }, [target], 10).nudge.x).toBe(8.5)
  })

  it('leaves things alone when nothing is near', () => {
    expect(snapMove({ x: 10, y: 10, width: 40, height: 40 }, [target], 6)).toEqual({ nudge: { x: 0, y: 0 }, guides: [] })
  })

  it('only moves the edges being resized', () => {
    const { nudge } = snapResize({ x: 198, y: 50, width: 98, height: 40 }, 'e', [target], 6)
    expect(nudge).toEqual({ x: 4, y: 0 })
  })

  it('makes a nearly square box square', () => {
    const box = { x: 0, y: 0, width: 96, height: 100 }
    expect(squareNudge(box, 'e', 6)).toEqual({ x: 4, y: 0 })
    expect(squareNudge(box, 'nw', 6)).toEqual({ x: -4, y: 0 })
    expect(squareNudge(box, 's', 6)).toEqual({ x: 0, y: -4 })
    // The width has already lined up with something, so the height follows it.
    expect(squareNudge(box, 'ne', 6, 'x')).toEqual({ x: 0, y: 4 })
    expect(squareNudge(box, 'se', 3)).toBeNull()
  })

  it('makes a box as tall as asked, compared to its width', () => {
    const box = { x: 0, y: 0, width: 196, height: 100 }
    expect(squareNudge(box, 'e', 6, undefined, 0.5)).toEqual({ x: 4, y: 0 })
    expect(squareNudge(box, 's', 6, undefined, 0.5)).toEqual({ x: 0, y: -2 })
    expect(squareNudge(box, 'n', 6, undefined, 0.5)).toEqual({ x: 0, y: 2 })
    expect(squareNudge({ ...box, width: 100 }, 'e', 6, undefined, 0.5)).toBeNull()
  })
})

it('spaces ruler numbers sensibly at any zoom', () => {
  expect([0.05, 0.5, 1, 2, 20].map(rulerStep)).toEqual([2000, 200, 100, 50, 5])
})
