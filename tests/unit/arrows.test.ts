import { beforeEach, describe, expect, it } from 'vitest'
import { anchorsOf, findSnap } from '../../src/renderer/src/arrows/attach'
import { dragHandle, handlesOf, tidyBends } from '../../src/renderer/src/arrows/handles'
import { elbowLegs, simplify } from '../../src/renderer/src/arrows/routing'
import { Editor } from '../../src/renderer/src/editor/editor'
import { createElement } from '../../src/renderer/src/scene/defaults'
import type { SceneElement } from '../../src/renderer/src/scene/model'
import { parseElements, sceneFromElements } from '../../src/renderer/src/scene/validate'

const left = { x: 0, y: 0, width: 100, height: 100 }
const right = { x: 300, y: 200, width: 100, height: 100 }
let editor: Editor
const all = () => editor.getState().scene.order.map((id) => editor.getState().scene.elements[id]!)
const arrow = () => all().find((e) => e.kind === 'arrow')!
const lookup = (id: string) => editor.getState().scene.elements[id]

function connect(patch: Partial<SceneElement> = {}): void {
  const [a, b] = all()
  editor.addArrow({
    ...createElement('arrow', { x: 0, y: 0, width: 1, height: 1 }),
    startAttachment: { id: a!.id, x: 1, y: 0.5 },
    endAttachment: { id: b!.id, x: 0, y: 0.5 },
    ...patch
  })
}

beforeEach(() => {
  editor = new Editor()
  editor.addShape('rectangle', left)
  editor.addShape('rectangle', right)
})

describe('attached arrows', () => {
  it('follow a shape that moves or changes size, in one undo step', () => {
    connect()
    expect(arrow().points).toEqual([{ x: 100, y: 50 }, { x: 300, y: 250 }])
    const before = editor.getState().scene
    editor.select([all()[1]!.id])
    editor.moveSelection({ x: 50, y: 10 })
    expect(arrow().points[1]).toEqual({ x: 350, y: 260 })
    editor.undo()
    expect(editor.getState().scene).toEqual(before)
  })

  it('keep their bends in place between two shapes that move together', () => {
    connect({ points: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 0 }] })
    editor.select(all().slice(0, 2).map((e) => e.id))
    editor.moveSelection({ x: 10, y: 20 })
    expect(arrow().points).toEqual([{ x: 110, y: 70 }, { x: 210, y: 20 }, { x: 310, y: 270 }])
  })

  it('let go when their shape is deleted, and take hold again on undo', () => {
    connect()
    const { points } = arrow()
    editor.select([all()[0]!.id])
    editor.deleteSelection()
    expect(arrow().startAttachment).toBeNull()
    expect(arrow().points).toEqual(points)
    editor.undo()
    expect(arrow().startAttachment).not.toBeNull()
  })

  it('survive saving, and drop links to shapes that are not there', () => {
    connect({ route: 'elbow' })
    const saved = JSON.parse(JSON.stringify(all())) as SceneElement[]
    expect(sceneFromElements(parseElements(saved)).elements[arrow().id]).toEqual(arrow())
    const alone = sceneFromElements(parseElements([saved[2]])).elements[arrow().id]!
    expect(alone.startAttachment).toBeNull()
    expect(alone.points).toEqual(arrow().points)
  })
})

describe('square-cornered routes', () => {
  const isSquare = (path: readonly { x: number; y: number }[]) =>
    path.slice(1).every((p, i) => Math.abs(p.x - path[i]!.x) < 0.01 || Math.abs(p.y - path[i]!.y) < 0.01)

  it('turn halfway between shapes that face each other', () => {
    const path = simplify(elbowLegs([{ x: 100, y: 50 }, { x: 300, y: 250 }], 'right', 'left', [left, right]).flat())
    expect(path).toEqual([{ x: 100, y: 50 }, { x: 200, y: 50 }, { x: 200, y: 250 }, { x: 300, y: 250 }])
  })

  it('never cut through the shapes they join, whichever sides are used', () => {
    const sides = { left: [0, 0.5], right: [1, 0.5], top: [0.5, 0], bottom: [0.5, 1] } as const
    const names = Object.keys(sides) as (keyof typeof sides)[]
    const at = (box: typeof left, [x, y]: readonly [number, number]) => ({ x: box.x + x * box.width, y: box.y + y * box.height })
    for (const other of [right, { ...right, x: -250 }, { ...right, x: 0, y: 180 }, { ...right, x: 160, y: 0 }]) {
      for (const from of names) {
        for (const to of names) {
          const path = simplify(elbowLegs([at(left, sides[from]), at(other, sides[to])], from, to, [left, other]).flat())
          expect(isSquare(path)).toBe(true)
          for (const box of [left, other]) {
            path.slice(1).forEach((b, i) => {
              for (let t = 0; t <= 1; t += 0.02) {
                const p = { x: path[i]!.x + (b.x - path[i]!.x) * t, y: path[i]!.y + (b.y - path[i]!.y) * t }
                const inside =
                  p.x > box.x + 0.1 && p.x < box.x + box.width - 0.1 && p.y > box.y + 0.1 && p.y < box.y + box.height - 0.1
                expect(inside, `${from} to ${to} passes through a shape`).toBe(false)
              }
            })
          }
        }
      }
    }
  })

  it('slide a stretch sideways, and forget the bend when it is dragged back', () => {
    connect({ route: 'elbow' })
    const slide = handlesOf(arrow(), lookup, 1).find((h) => h.type === 'slide')!
    expect(slide).toMatchObject({ axis: 'x', at: { x: 200, y: 150 } })
    editor.setPreview({ [arrow().id]: dragHandle(arrow(), slide, { x: 250, y: 0 }, null) })
    editor.commitPreview()
    expect(arrow().path.map((p) => p.x)).toEqual([100, 250, 250, 300])

    const again = handlesOf(arrow(), lookup, 1).find((h) => h.type === 'slide')!
    editor.setPreview({ [arrow().id]: dragHandle(arrow(), again, { x: 201, y: 0 }, null) })
    editor.commitPreview()
    expect(arrow().points).toHaveLength(3)
    expect(tidyBends(arrow(), lookup, 1).points).toHaveLength(2)
  })
})

describe('snapping', () => {
  it('prefers the middle of a side, then the edge, then nothing', () => {
    const [box] = all()
    expect(findSnap([box!], { x: 108, y: 58 }, 1)?.point).toEqual({ x: 100, y: 50 })
    expect(findSnap([box!], { x: 108, y: 90 }, 1)?.point).toEqual({ x: 100, y: 90 })
    expect(findSnap([box!], { x: 130, y: 50 }, 1)).toBeNull()
  })

  it('puts side points on the real edge of shapes that do not fill their box', () => {
    const triangle = createElement('triangle', left)
    const [top, rightSide, bottom, leftSide] = anchorsOf(triangle)
    expect([top, rightSide, bottom, leftSide]).toEqual([
      { x: 50, y: 0 },
      { x: 75, y: 50 },
      { x: 50, y: 100 },
      { x: 25, y: 50 }
    ])
  })
})
