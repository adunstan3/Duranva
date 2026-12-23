import { describe, expect, it } from 'vitest'
import { attachedPoint, findSnap } from '../../src/renderer/src/arrows/attach'
import { Editor } from '../../src/renderer/src/editor/editor'
import { resizePatches, rotatePatches } from '../../src/renderer/src/editor/transform'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { boundsOf, centreOf, handles, rotatePoint } from '../../src/renderer/src/scene/geometry'
import type { SceneElement } from '../../src/renderer/src/scene/model'

const shape = (patch: Partial<SceneElement> = {}): SceneElement => ({
  ...createElement('rectangle', { x: 100, y: 100, width: 200, height: 100 }),
  ...patch
})
/** Where a corner or side of an element is on the canvas. */
const at = (e: SceneElement, fx: number, fy: number) =>
  rotatePoint({ x: e.x + e.width * fx, y: e.y + e.height * fy }, centreOf(e), e.rotation)

it('finds the upright box around a turned shape', () => {
  const { x, y, width, height } = boundsOf(shape({ rotation: 90 }))
  expect([x, y, width, height].map(Math.round)).toEqual([150, 50, 100, 200])
})

describe('resizing', () => {
  it('keeps the opposite side in place at any angle', () => {
    for (const rotation of [0, 30, 90, 200]) {
      for (const handle of handles) {
        const before = shape({ rotation })
        const patch = resizePatches([before], before, handle, { x: 13, y: -7 }, false)[before.id]
        const after = { ...before, ...patch }
        const fx = handle.includes('w') ? 1 : handle.includes('e') ? 0 : 0.5
        const fy = handle.includes('n') ? 1 : handle.includes('s') ? 0 : 0.5
        expect(at(after, fx, fy).x).toBeCloseTo(at(before, fx, fy).x)
        expect(at(after, fx, fy).y).toBeCloseTo(at(before, fx, fy).y)
      }
    }
  })
})

it('turns several things together, and back again', () => {
  const [a, b] = [shape(), shape({ x: 500, rotation: 350 })]
  const patches = rotatePatches([a, b], { x: 300, y: 300 }, 20)
  expect(patches[b.id]!.rotation).toBe(10)
  const turned = [a, b].map((e) => ({ ...e, ...patches[e.id] }))
  const back = rotatePatches(turned, { x: 300, y: 300 }, -20)
  expect(back[a.id]!.x).toBeCloseTo(a.x)
  expect(back[b.id]!.y).toBeCloseTo(b.y)
  expect(back[b.id]!.rotation).toBe(350)
})

it('keeps the top of turned text in place as it grows', () => {
  const editor = new Editor()
  editor.startNewText({ x: 0, y: 0 }, 200)
  editor.setEditingText('One')
  editor.finishEditing()
  editor.styleSelection({ rotation: 90 })
  const text = () => editor.selectedElements()[0]!
  const before = at(text(), 0, 0)
  editor.startEditing(text().id)
  editor.setEditingText('One\nTwo\nThree')
  editor.finishEditing()
  expect(at(text(), 0, 0).x).toBeCloseTo(before.x)
  expect(at(text(), 0, 0).y).toBeCloseTo(before.y)
})

it('attaches arrows to the real edge of a turned shape', () => {
  const turned = shape({ rotation: 90 })
  // Its short side now faces down.
  const snap = findSnap([turned], { x: 203, y: 256 }, 1)!
  expect(Math.round(snap.point.x)).toBe(200)
  expect(Math.round(snap.point.y)).toBe(250)
  expect(attachedPoint(turned, snap.attachment).y).toBeCloseTo(250)
})
