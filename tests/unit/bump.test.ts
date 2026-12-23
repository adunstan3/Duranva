import { expect, it } from 'vitest'
import { freeMove, limitDrag } from '../../src/renderer/src/editor/bump'
import { Editor } from '../../src/renderer/src/editor/editor'
import { pagesIn } from '../../src/renderer/src/scene/masters'
import type { Bounds } from '../../src/renderer/src/scene/geometry'
import { elementsInOrder, type SceneElement } from '../../src/renderer/src/scene/model'
import { visibleElements } from '../../src/renderer/src/scene/tree'
import { parseElements, sceneFromElements } from '../../src/renderer/src/scene/validate'

const box = (x: number, y: number, width = 100, height = 100): Bounds => ({ x, y, width, height })
const overlap = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.width - 0.01 && b.x < a.x + a.width - 0.01 && a.y < b.y + b.height - 0.01 && b.y < a.y + a.height - 0.01
const sections = (editor: Editor) => elementsInOrder(editor.getState().scene).filter((e) => e.kind === 'section')
const find = (editor: Editor, name: string): SceneElement => elementsInOrder(editor.getState().scene).find((e) => e.name === name)!
const hasOverlap = (editor: Editor) => {
  const all = sections(editor)
  return all.some((a, i) => all.slice(i + 1).some((b) => overlap(a, b)))
}
function editorWith(...boxes: Bounds[]): Editor {
  const editor = new Editor()
  editor.setView({ width: 1000, height: 800 })
  for (const each of boxes) editor.addShape('section', each)
  return editor
}
const place = (editor: Editor, name: string, patch: Partial<Bounds>) => {
  editor.setPreview({ [find(editor, name).id]: patch })
  editor.commitPreview()
}

it('stops at an edge, slides along it, and comes out on the other side', () => {
  const others = [box(200, 0)]
  expect(freeMove([box(0, 0)], others, { x: 50, y: 0 })).toEqual({ x: 50, y: 0 })
  expect(freeMove([box(0, 0)], others, { x: 130, y: 10 })).toEqual({ x: 100, y: 10 })
  expect(freeMove([box(0, 0)], others, { x: 270, y: 10 })).toEqual({ x: 300, y: 10 })
  // The gap to the next one is too small.
  expect(freeMove([box(0, 0)], [...others, box(350, 0)], { x: 250, y: 20 })).toEqual({ x: 250, y: 100 })
})

it('goes as far as it can when dragged, then slides', () => {
  const drag = limitDrag({ x: 200, y: 100 }, ({ x }) => x <= 50)
  expect(drag).toEqual({ x: 50, y: 100 })
})

it('never lets sections overlap, whatever is done to them', () => {
  let seed = 7
  const random = (limit: number) => (seed = (seed * 16807) % 2147483647) % limit
  const editor = editorWith()
  for (let i = 0; i < 250; i++) {
    const all = sections(editor)
    const some = all.filter(() => random(3) === 0).map((e) => e.id)
    editor.select(some)
    const action = random(8)
    if (action === 0 && all.length < 12) editor.addShape('section', box(random(900), random(700), 50 + random(300), 50 + random(300)))
    else if (action === 1 && some[0]) {
      editor.setPreview({ [some[0]]: { width: 50 + random(500), height: 50 + random(500) } })
      editor.commitPreview()
    } else if (action === 2 && all.length < 12) editor.duplicateSelection()
    else if (action === 3) editor.alignSelection('left')
    else if (action === 4) editor.distributeSelection('horizontal')
    else if (action === 5 && all.length < 12) editor.paste(all.slice(0, 2), { x: 20, y: 20 })
    else editor.moveSelection({ x: random(800) - 400, y: random(600) - 300 })
    expect(hasOverlap(editor)).toBe(false)
  }
  expect(sections(editor).length).toBeGreaterThan(5)
})

it('takes its contents along when it has to move, in one undo step', () => {
  const editor = editorWith(box(0, 0, 400, 300), box(500, 0, 400, 300))
  editor.addShape('rectangle', box(550, 50))
  const before = editor.getState().scene
  place(editor, 'Section 1', { width: 700 })
  expect(hasOverlap(editor)).toBe(false)
  expect(find(editor, 'Rectangle 1').x).toBe(550)
  editor.undo()
  expect(editor.getState().scene).toEqual(before)
  place(editor, 'Section 2', { x: 350 })
  expect(find(editor, 'Section 2').x).toBe(400)
  editor.undo()
  expect(editor.getState().scene).toEqual(before)
})

it('leaves older drawings as they are until a section is moved', () => {
  const editor = editorWith(box(0, 0, 400, 300))
  const [first] = sections(editor)
  const loose = { ...first!, id: 'shape', kind: 'rectangle' as const, name: 'Loose', x: 350 }
  const stored = [loose, first!, { ...first!, id: 'other', name: 'Section 2', x: 200 }, { ...loose, id: 'inside', parent: first!.id, name: 'Inside' }]
  const scene = sceneFromElements(parseElements(stored))
  expect(scene.elements['other']!.x).toBe(200)
  // Behind everything, also behind what sticks out of an earlier section.
  expect(visibleElements(scene).map((e) => e.name)).toEqual(['Section 1', 'Section 2', 'Inside', 'Loose'])
  const old = new Editor()
  old.commit([{ type: 'replace', scene }])
  old.select(['other'])
  old.styleSelection({ fill: '#FF0000' })
  expect(old.getState().scene.elements['other']!.x).toBe(200)
  old.moveSelection({ x: 10, y: 0 })
  expect(hasOverlap(old)).toBe(false)
})

it('keeps the order of the pages, which only dragging in the list changes', () => {
  const editor = editorWith(box(0, 0), box(200, 0), box(400, 0))
  const names = () => pagesIn(editor.getState().scene).map((e) => e.name)
  const id = (name: string) => find(editor, name).id
  editor.select([id('Section 1')])
  editor.arrangeSelection('front')
  expect(names()).toEqual(['Section 1', 'Section 2', 'Section 3'])
  editor.moveInTree([id('Section 3')], id('Section 1'), 'above')
  expect(names()).toEqual(['Section 3', 'Section 1', 'Section 2'])
  editor.addShape('rectangle', box(1000, 1000))
  editor.moveInTree([id('Section 3')], id('Rectangle 1'), 'above')
  editor.select([id('Rectangle 1')])
  editor.arrangeSelection('back')
  expect(names()).toEqual(['Section 3', 'Section 1', 'Section 2'])
  expect(elementsInOrder(editor.getState().scene).at(-1)!.name).toBe('Rectangle 1')
})
