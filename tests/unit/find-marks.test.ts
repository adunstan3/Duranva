import { expect, it } from 'vitest'
import { toScreen } from '../../src/renderer/src/editor/camera'
import { Editor } from '../../src/renderer/src/editor/editor'
import { findMarks } from '../../src/renderer/src/editor/findMarks'
import { createElement } from '../../src/renderer/src/scene/defaults'

const any = { matchCase: false }
// In these tests, letters are half as wide as the font size: 10 pixels.
const words = (text: string, width: number) => ({ ...createElement('text', { x: 100, y: 50, width, height: 24 }, 'Text 1'), text, fontSize: 20, align: 'left' as const, verticalAlign: 'top' as const })

it('marks every match where its letters are', () => {
  const marks = findMarks(words('relay to Relay', 400), 'relay', any, null)
  expect(marks.map(({ index, boxes }) => [index, boxes])).toEqual([
    [0, [{ x: 100, y: 50, width: 50, height: 24 }]],
    [1, [{ x: 190, y: 50, width: 50, height: 24 }]]
  ])
  const [right] = findMarks({ ...words('to relay', 400), align: 'right' }, 'relay', any, null)
  expect(right!.boxes[0]!.x).toBe(450)
})

it('marks both parts of a match that runs on to the next line', () => {
  const [mark, ...others] = findMarks(words('main relay alpha', 100), 'relay alpha', any, null)
  expect(others).toEqual([])
  expect(mark!.boxes).toEqual([
    { x: 150, y: 50, width: 50, height: 24 },
    { x: 100, y: 74, width: 50, height: 24 }
  ])
})

it('finds its way in cells and titles', () => {
  const table = { ...createElement('table', { x: 0, y: 0, width: 400, height: 100 }, 'Table 1'), cells: [['Site', 'Relay'], ['Relay', '']] }
  const marks = findMarks(table, 'relay', any, null)
  expect(marks).toHaveLength(2)
  expect(marks[0]!.boxes[0]!.x).toBeGreaterThan(marks[1]!.boxes[0]!.x)
  expect(marks[0]!.boxes[0]!.y).toBeLessThan(marks[1]!.boxes[0]!.y)
  const page = createElement('section', { x: 0, y: 0, width: 400, height: 100 }, 'North relay')
  expect(findMarks(page, 'relay', any, null)).toEqual([{ index: 0, boxes: [], inTitle: { start: 6, end: 11 } }])
})

it('replaces one match and leaves the others', () => {
  const editor = new Editor()
  editor.addText('relay and relay and relay')
  const [id] = editor.getState().scene.order
  expect(editor.replaceText([id!], 'relay', 'node', any, 1)).toEqual({ replaced: 1, locked: 0 })
  expect(editor.getState().scene.elements[id!]!.text).toBe('relay and node and relay')
})

it('goes to the title of a section, not to its middle', () => {
  const editor = new Editor()
  const view = { width: 1000, height: 800 }
  editor.setView(view)
  editor.addPage('slide')
  const [id] = editor.getState().scene.order
  const page = editor.getState().scene.elements[id!]!
  // Close to the middle of the page, where its title is out of sight.
  editor.reveal(id!)
  editor.lookFor('section', false)
  editor.zoomBy(8)
  editor.goToMatch({ id: id!, index: 0 })
  const { camera } = editor.getState()
  const corner = toScreen(camera, page)
  expect(corner.x).toBeGreaterThan(0)
  expect(corner.x).toBeLessThan(view.width)
  expect(corner.y).toBeGreaterThan(100)
  expect(corner.y).toBeLessThan(view.height)
})
