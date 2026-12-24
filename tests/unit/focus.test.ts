import { beforeEach, expect, it } from 'vitest'
import { cameraBetween, focusOn, toScreen } from '../../src/renderer/src/editor/camera'
import { Editor } from '../../src/renderer/src/editor/editor'

const view = { width: 1000, height: 700 }
let editor: Editor
let ids: string[]
const focused = () => editor.getState().focused?.id

beforeEach(() => {
  editor = new Editor()
  editor.setView(view)
  for (const x of [0, 500, 1000]) editor.addShape('section', { x, y: 0, width: 400, height: 225 })
  ids = editor.focusableSections().map((e) => e.id)
})

it('keeps a section clear of what lies over the top and the bottom', () => {
  const { x, y, width, height } = toScreen(focusOn({ x: 30, y: 40, width: 100, height: 100 }, view), { x: 30, y: 40, width: 100, height: 100 })
  expect(y).toBeGreaterThan(64)
  expect(y + height).toBeLessThan(700 - 136)
  expect(x + width / 2).toBeCloseTo(500)
})

it('starts and ends a move exactly where it should', () => {
  const [from, to] = [{ x: 10, y: 20, zoom: 0.5 }, { x: -300, y: 90, zoom: 3 }]
  for (const [t, camera] of [[0, from], [1, to]] as const) {
    const at = cameraBetween(from, to, view, t)
    for (const key of ['x', 'y', 'zoom'] as const) expect(at[key]).toBeCloseTo(camera[key])
  }
})

it('goes through the sections, stops at the ends and goes back to the view from before', () => {
  const before = editor.getState().camera
  editor.focusSection(ids[1]!)
  editor.focusNext(1)
  editor.focusNext(1)
  expect(focused()).toBe(ids[2])
  editor.focusNext(-1)
  editor.focusNext(-1)
  editor.focusNext(-1)
  expect(focused()).toBe(ids[0])
  editor.leaveFocus(true)
  expect(focused()).toBeUndefined()
  expect(editor.getState().camera).toEqual(before)
})

it('ends when the view moves or the section is deleted, but not when the window changes size', () => {
  editor.focusSection(ids[0]!)
  editor.setView({ width: 800, height: 600 })
  expect(focused()).toBe(ids[0])
  editor.panBy({ x: 1, y: 0 })
  expect(focused()).toBeUndefined()
  editor.focusSection(ids[0]!)
  editor.select([ids[0]!])
  editor.deleteSelection()
  expect(focused()).toBeUndefined()
})
