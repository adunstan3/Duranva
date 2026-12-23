import { expect, it } from 'vitest'
import { connect } from '../../src/renderer/src/arrows/connect'
import { solveArrow } from '../../src/renderer/src/arrows/solve'
import { Editor } from '../../src/renderer/src/editor/editor'
import { layeredLayout, withoutLoops } from '../../src/renderer/src/editor/tidy'
import { boundsIntersect } from '../../src/renderer/src/scene/geometry'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { elementsInOrder, type SceneElement } from '../../src/renderer/src/scene/model'

const box = (id: string) => ({ id, width: 100, height: 60 })

it('turns around only what makes a loop', () => {
  const edges = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }]
  const { edges: next, turned } = withoutLoops(['a', 'b', 'c'], edges)
  expect([...turned]).toEqual([edges[2]])
  expect(next[2]).toEqual({ from: 'a', to: 'c' })
})

it('centres a parent on its children, without crossings or overlaps', () => {
  const { middles: at } = layeredLayout(
    ['a', 'x', 'y', 'z', 'end'].map(box),
    [['a', 'x'], ['a', 'y'], ['a', 'z'], ['x', 'end'], ['y', 'end'], ['z', 'end']].map(([from, to]) => ({ from: from!, to: to! })),
    true
  )
  expect(at.get('a')!.y).toBeCloseTo(at.get('y')!.y)
  expect(at.get('end')!.y).toBeCloseTo(at.get('y')!.y)
  expect(at.get('y')!.y - at.get('x')!.y).toBeCloseTo(110)
  expect(at.get('x')!.x - at.get('a')!.x).toBeCloseTo(200)
})

function messy() {
  const editor = new Editor()
  const places = [[0, 0], [310, 170], [290, -140], [130, 90], [620, 30]]
  places.forEach(([x, y]) => editor.addShape('rectangle', { x: x!, y: y!, width: 100, height: 60 }))
  const shapes = () => elementsInOrder(editor.getState().scene).filter((e) => e.kind === 'rectangle')
  const join = (a: number, b: number) => {
    const all = shapes()
    const { arrow } = connect(all[a]!, 1, null, { target: all[b]!, point: all[b]!, attachment: { id: all[b]!.id, x: 0, y: 0.5 } })
    editor.addArrow({ ...arrow, ...solveArrow(arrow, (id) => editor.getState().scene.elements[id]) })
  }
  return { editor, shapes, join }
}
const overlap = (shapes: readonly SceneElement[]) => shapes.some((a, i) => shapes.slice(i + 1).some((b) => boundsIntersect(a, b)))

it('tidies joined shapes in one step, leaves the rest, and keeps arrows attached', () => {
  const { editor, shapes, join } = messy()
  join(0, 1)
  join(0, 2)
  join(1, 4)
  join(4, 0)
  editor.select([])
  const before = shapes()
  expect(editor.tidyUp()).toBe(true)
  const [first, second, third, loose, last] = shapes()
  expect(loose).toEqual(before[3])
  expect(second!.x).toBe(third!.x)
  expect(first!.x).toBeLessThan(second!.x)
  expect(second!.x).toBeLessThan(last!.x)
  expect(overlap([first!, second!, third!, last!])).toBe(false)
  const arrows = elementsInOrder(editor.getState().scene).filter((e) => e.kind === 'arrow')
  expect(arrows[0]!.points[0]).toEqual({ x: first!.x + 100, y: first!.y + 30 })
  // The one that goes back over two steps has a lane of its own between the shapes.
  expect(arrows[3]!.startAttachment!.x).toBe(0)
  const lane = arrows[3]!.points.find((p) => p.x === second!.x + 50)
  expect([second!, third!].some((e) => lane!.y >= e.y && lane!.y <= e.y + e.height)).toBe(false)

  const tidy = shapes()
  editor.tidyUp()
  expect(shapes()).toEqual(tidy)
  editor.undo()
  editor.undo()
  expect(shapes()).toEqual(before)
})

it('lines up a selection without arrows in rows', () => {
  const { editor, shapes } = messy()
  editor.selectAll()
  editor.tidyUp()
  expect(overlap(shapes())).toBe(false)
  expect(new Set(shapes().map((e) => e.y)).size).toBeLessThan(4)
  editor.select([])
  expect(editor.tidyUp()).toBe(false)
})

it('moves a group as one', () => {
  const { editor, shapes, join } = messy()
  join(0, 1)
  const [a, b] = [shapes()[1]!.id, shapes()[3]!.id]
  editor.select([a, b])
  editor.groupSelection()
  const gap = () => editor.getState().scene.elements[b]!.x - editor.getState().scene.elements[a]!.x
  const before = gap()
  editor.select([])
  editor.tidyUp()
  expect(gap()).toBe(before)
})

it('does nothing to an empty drawing', () => {
  expect(new Editor().tidyUp()).toBe(false)
  expect(createElement('arrow', { x: 0, y: 0, width: 1, height: 1 }).points).toHaveLength(2)
})
