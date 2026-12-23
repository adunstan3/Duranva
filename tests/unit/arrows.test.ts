import { beforeEach, describe, expect, it } from 'vitest'
import { anchorsOf, findSnap, type Snap } from '../../src/renderer/src/arrows/attach'
import { dragHandle, handlesOf, removeStretch, tidyBends } from '../../src/renderer/src/arrows/handles'
import { elbowLegs, simplify } from '../../src/renderer/src/arrows/routing'
import { shapeAs } from '../../src/renderer/src/arrows/square'
import { solveArrow } from '../../src/renderer/src/arrows/solve'
import { straightEnd, straighteningNudge } from '../../src/renderer/src/arrows/straight'
import { Editor } from '../../src/renderer/src/editor/editor'
import { rotatePatches } from '../../src/renderer/src/editor/transform'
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
    const slide = handlesOf(arrow(), 1).find((h) => h.type === 'slide')!
    expect(slide).toMatchObject({ axis: 'x', at: { x: 200, y: 150 } })
    editor.setPreview({ [arrow().id]: dragHandle(arrow(), slide, { x: 250, y: 0 }, null) })
    editor.commitPreview()
    expect(arrow().path.map((p) => p.x)).toEqual([100, 250, 250, 300])

    const again = handlesOf(arrow(), 1).find((h) => h.type === 'slide')!
    editor.setPreview({ [arrow().id]: dragHandle(arrow(), again, { x: 201, y: 0 }, null) })
    editor.commitPreview()
    expect(arrow().points).toHaveLength(3)
    expect(tidyBends(arrow(), lookup, 1).points).toHaveLength(2)
  })
})

describe('shaped arrows', () => {
  /** An arrow with these corners, between two free ends. */
  const shaped = (corners: readonly (readonly [number, number])[]) => {
    const points = corners.map(([x, y]) => ({ x, y }))
    editor.addArrow({ ...createElement('arrow', { x: 0, y: 0, width: 1, height: 1 }), route: 'elbow', ...shapeAs(points) })
  }
  const corners = () => arrow().path.map(({ x, y }) => [Math.round(x), Math.round(y)])
  const slide = (stretch: number, to: number, reach = 6) => {
    const handle = handlesOf(arrow(), 1).find((h) => h.type === 'slide' && h.stretch === stretch)!
    editor.setPreview({ [arrow().id]: dragHandle(arrow(), handle, { x: to, y: to }, null, reach) })
    editor.commitPreview()
  }
  /** From a drawing where the U-turns wouldn't flatten. */
  const winding = [[90, 147], [226, 147], [226, 264], [285, 264], [285, 173], [344, 173], [344, 233], [373, 233], [373, 117], [458, 117], [458, 93], [510, 93]] as const

  it('keep exactly the corners they were given, and let every inner stretch be grabbed', () => {
    shaped(winding)
    expect(corners()).toEqual(winding)
    expect(handlesOf(arrow(), 1).filter((h) => h.type === 'slide')).toHaveLength(winding.length - 3)
  })

  it('flatten a U-turn when its bottom is dragged up to a neighbour', () => {
    shaped(winding)
    slide(2, 170)
    expect(corners()).toEqual([[90, 147], [226, 147], [226, 173], [344, 173], ...winding.slice(6)])
    slide(4, 176)
    expect(corners()).toEqual([[90, 147], [226, 147], [226, 173], [373, 173], ...winding.slice(8)])
    slide(2, 150)
    expect(corners()).toEqual([[90, 147], [373, 147], ...winding.slice(8)])
  })

  it('never gain corners from sliding an inner stretch', () => {
    shaped(winding)
    for (const [stretch, to] of [[2, 400], [3, 300], [5, 500], [1, 60], [8, 20]] as const) {
      slide(stretch, to, 0)
      expect(corners()).toHaveLength(winding.length)
    }
  })

  it('keep their shape between attached ends, whichever way a shape moves', () => {
    connect({ route: 'elbow' })
    slide(1, 250)
    editor.select([all()[1]!.id])
    editor.moveSelection({ x: 40, y: -300 })
    expect(corners()).toEqual([[100, 50], [250, 50], [250, -50], [340, -50]])
    // Too close to turn there, so it goes another way for now, and comes back afterwards.
    editor.moveSelection({ x: -500, y: 0 })
    expect(corners()[0]).toEqual([100, 50])
    expect(corners().at(-1)).toEqual([-160, -50])
    editor.moveSelection({ x: 500, y: 0 })
    expect(corners()).toEqual([[100, 50], [250, 50], [250, -50], [340, -50]])
  })

  it('keep every bend but the nearest when a box is dragged, even if they came from an older version', () => {
    // Older versions kept points that the arrow passed through, and found the way between them again each time.
    // The bottom of this U used to follow the bottom of the box.
    connect({ route: 'elbow', points: [{ x: 0, y: 0 }, { x: 200, y: 90 }, { x: 230, y: 20 }, { x: 0, y: 0 }] })
    const before = corners()
    expect(arrow().squareFrom).toBeNull()
    expect(before.slice(1, 5)).toEqual([[200, 50], [200, 110], [230, 110], [230, 0]])
    editor.select([all()[0]!.id])
    for (const y of [-15, -5, -40, 160]) {
      editor.moveSelection({ x: -10, y })
      const [start, ...rest] = corners()
      expect(start).toEqual([all()[0]!.x + 100, all()[0]!.y + 50])
      expect(rest[0]).toEqual([before[1]![0], start![1]])
      expect(rest.slice(1)).toEqual(before.slice(2))
    }
    for (let i = 0; i < 4; i++) editor.undo()
    expect(corners()).toEqual(before)
  })

  it('leave a piece behind at each end when a straight one is dragged, and can be straightened', () => {
    shaped([[0, 500], [200, 500]])
    slide(0, 560)
    expect(corners()).toEqual([[0, 500], [20, 500], [20, 560], [180, 560], [180, 500], [200, 500]])
    const bottom = handlesOf(arrow(), 1).find((h) => h.type === 'slide' && h.stretch === 2)!
    if (bottom.type !== 'slide') throw new Error()
    editor.setPreview({ [arrow().id]: removeStretch(arrow(), bottom) })
    editor.commitPreview()
    expect(corners()).toEqual([[0, 500], [200, 500]])
  })

  it('turn with the rest, and survive saving', () => {
    shaped(winding)
    const saved = parseElements(JSON.parse(JSON.stringify(all())))
    expect(sceneFromElements(saved).elements[arrow().id]).toEqual(arrow())
    const turned = { ...arrow(), ...rotatePatches([arrow()], { x: 0, y: 0 }, 90)[arrow().id] }
    expect(solveArrow(turned, lookup).path!.map(({ x, y }) => [Math.round(y), Math.round(-x)])).toEqual(winding)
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

describe('straightening', () => {
  const nudge = (x: number, y: number, reach = 9) => {
    const { scene } = editor.getState()
    return straighteningNudge(scene, [all()[1]!], { x, y }, reach)
  }

  it('moves a shape the last few pixels to where its arrow has no step', () => {
    connect({ route: 'elbow' })
    // The arrow leaves at y 50, and arrives at y 250.
    expect(nudge(0, -196)).toEqual({ y: -4 })
    expect(nudge(0, -205)).toEqual({ y: 5 })
    expect(nudge(0, -180)).toEqual({})
    connect({ route: 'elbow', startAttachment: { id: all()[0]!.id, x: 0.5, y: 1 }, endAttachment: { id: all()[1]!.id, x: 0.5, y: 0 } })
    expect(nudge(-297, 0)).toEqual({ x: -3 })
  })

  it('leaves arrows alone that would still have bends, or move along', () => {
    // Out of the right side and into the right side: level, but never straight.
    connect({ route: 'elbow', endAttachment: { id: all()[1]!.id, x: 1, y: 0.5 } })
    expect(nudge(0, -196)).toEqual({})
    const { scene } = editor.getState()
    expect(straighteningNudge(scene, all().slice(0, 2), { x: 0, y: -196 }, 9)).toEqual({})
  })

  it('straightens a dragged end, on a shape or on its own', () => {
    connect({ route: 'elbow' })
    const end = { type: 'end', index: 1, at: arrow().points[1]! } as const
    const put = (to: { x: number; y: number }, snap: Snap | null) =>
      straightEnd(arrow(), false, to, snap, 9, lookup, (point, stuck) => dragHandle(arrow(), end, point, stuck))
    expect(put({ x: 250, y: 56 }, null)?.point).toEqual({ x: 250, y: 50 })
    expect(put({ x: 250, y: 70 }, null)).toBeNull()

    // The middle of the other shape is 5 below, which would have left a step.
    editor.select([all()[1]!.id])
    editor.moveSelection({ x: 0, y: -195 })
    const to = { x: 299, y: 54 }
    const near = findSnap([all()[1]!], to, 1)!
    expect(near.point).toEqual({ x: 300, y: 55 })
    const straight = put(to, near)!
    expect(straight.point).toEqual({ x: 300, y: 50 })
    expect(straight.snap?.attachment).toMatchObject({ x: 0, y: 0.45 })
  })
})

describe('a shape that becomes another kind', () => {
  it('keeps the arrow at the middle of its side', () => {
    editor = new Editor()
    editor.addShape('rectangle', { x: 0, y: 0, width: 100, height: 60 })
    editor.addShape('rectangle', right)
    connect()
    editor.select([all()[0]!.id])
    editor.changeShape('triangle')
    // Halfway down the right side of the triangle.
    expect(arrow().points[0]).toEqual({ x: 75, y: 30 })
    editor.undo()
    expect(arrow().points[0]).toEqual({ x: 100, y: 30 })
  })
})

describe('linked copies in older drawings', () => {
  it('open as ordinary shapes', () => {
    const original = createElement('rectangle', left, 'Rectangle 1')
    const copy = { ...createElement('rectangle', right, 'Rectangle 2'), fill: '#D32F2F', linkedTo: original.id }
    const opened = parseElements([original, copy])
    expect(opened[1]).toMatchObject({ ...right, name: 'Rectangle 2', fill: '#D32F2F' })
    expect(opened[1]).not.toHaveProperty('linkedTo')
  })
})
