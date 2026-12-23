import { beforeEach, describe, expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { elementsInOrder, type SceneElement } from '../../src/renderer/src/scene/model'

let editor: Editor
const all = () => elementsInOrder(editor.getState().scene)
const named = (name: string) => all().find((e) => e.name === name)!
const shape = (e: SceneElement) => [e.x, e.y, e.width, e.height]

beforeEach(() => {
  editor = new Editor()
  editor.addShape('rectangle', { x: 0, y: 0, width: 100, height: 60 })
})

describe('a linked copy of one shape', () => {
  let original: string
  let copy: string
  beforeEach(() => {
    original = named('Rectangle 1').id
    editor.addLinkedCopy()
    copy = named('Rectangle 2').id
  })
  const at = (id: string) => editor.getState().scene.elements[id]!

  it('becomes another shape along with its original', () => {
    editor.select([original])
    editor.changeShape('ellipse')
    expect([at(original).kind, at(copy).kind]).toEqual(['ellipse', 'ellipse'])
    editor.undo()
    expect([at(original).kind, at(copy).kind]).toEqual(['rectangle', 'rectangle'])
  })

  it('keeps arrows on the edge of a shape that becomes another one', () => {
    const arrow = {
      ...createElement('arrow', { x: 100, y: 30, width: 200, height: 0 }),
      startAttachment: { id: original, x: 1, y: 0.5 }
    }
    editor.commit([{ type: 'add', element: arrow, index: 2 }])
    editor.select([original])
    editor.changeShape('triangle')
    // Halfway down the right side of the triangle.
    expect(at(arrow.id).points[0]).toEqual({ x: 75, y: 30 })
    editor.undo()
    expect(at(arrow.id).points[0]).toEqual({ x: 100, y: 30 })
  })

  it('takes over changes in one undoable step', () => {
    editor.select([original])
    editor.styleSelection({ fill: '#FF0000', text: 'Radar' })
    expect(at(copy)).toMatchObject({ fill: '#FF0000', text: 'Radar' })
    editor.undo()
    expect(at(copy).fill).toBe(at(original).fill)
    expect(at(copy).fill).not.toBe('#FF0000')
    editor.redo()
    expect(at(copy).fill).toBe('#FF0000')
  })

  it('keeps what was changed on the copy, and never changes the original', () => {
    editor.styleSelection({ text: 'Bravo' })
    expect(at(original).text).toBe('')
    editor.select([original])
    editor.styleSelection({ text: 'Alpha', bold: true })
    expect(at(copy)).toMatchObject({ text: 'Bravo', bold: true })
  })

  it('follows a change of size but not a move', () => {
    editor.select([original])
    editor.moveSelection({ x: -300, y: 50 })
    expect(shape(at(copy))).toEqual([20, 20, 100, 60])
    // Dragging the left edge.
    editor.styleSelection({ x: -350, width: 150 })
    expect(shape(at(copy))).toEqual([-30, 20, 150, 60])
  })

  it('can be unlinked, and duplicates follow the same original', () => {
    editor.duplicateSelection()
    const [second] = editor.getState().selection
    expect(at(second!).linkedTo).toBe(original)
    editor.select([copy])
    editor.unlinkSelection()
    editor.select([original])
    editor.styleSelection({ fill: '#FF0000' })
    expect(at(copy).fill).not.toBe('#FF0000')
    expect(at(second!).fill).toBe('#FF0000')
  })

  it('makes the first copy the new original when that is deleted', () => {
    editor.addLinkedCopy()
    const [second] = editor.getState().selection
    editor.select([original])
    editor.deleteSelection()
    expect(at(copy).linkedTo).toBeNull()
    expect(at(second!).linkedTo).toBe(copy)
    editor.select([copy])
    editor.styleSelection({ fill: '#FF0000' })
    expect(at(second!).fill).toBe('#FF0000')
  })
})

describe('a linked copy of a group', () => {
  const parts = (group: string) => all().filter((e) => e.parent === group)
  let group: string
  let copy: string
  beforeEach(() => {
    editor.addShape('ellipse', { x: 200, y: 0, width: 50, height: 50 })
    editor.selectAll()
    editor.groupSelection()
    ;[group] = editor.getState().selection as [string]
    editor.addLinkedCopy()
    ;[copy] = editor.getState().selection as [string]
    editor.moveSelection({ x: 480, y: 80 })
  })

  it('follows parts that move, are added, reordered and removed', () => {
    const [box, ellipse] = parts(group)
    editor.select([ellipse!.id])
    editor.moveSelection({ x: 10, y: 0 })
    expect(parts(copy).map((e) => [e.x, e.y])).toEqual([[500, 100], [710, 100]])

    editor.duplicateSelection()
    expect(parts(group)).toHaveLength(3)
    expect(parts(copy).map((e) => [e.x, e.y])).toEqual([[500, 100], [710, 100], [730, 120]])

    editor.arrangeSelection('back')
    expect(parts(copy).map((e) => e.linkedTo)).toEqual(parts(group).map((e) => e.id))

    editor.select([box!.id])
    editor.deleteSelection()
    expect(parts(copy)).toHaveLength(2)
    editor.undo()
    expect(parts(copy)).toHaveLength(3)
  })

  it('stays where it is when the whole original moves', () => {
    editor.select([group])
    editor.moveSelection({ x: 0, y: 500 })
    expect(parts(copy).map((e) => [e.x, e.y])).toEqual([[500, 100], [700, 100]])
  })

  it('carries changes on to copies of copies', () => {
    // A group that contains the copy, and a linked copy of that.
    editor.addShape('triangle', { x: 900, y: 0, width: 50, height: 50 })
    editor.select([copy, editor.getState().selection[0]!])
    editor.groupSelection()
    editor.addLinkedCopy()
    editor.select([parts(group)[0]!.id])
    editor.styleSelection({ fill: '#FF0000' })
    expect(all().filter((e) => e.fill === '#FF0000')).toHaveLength(3)
  })

  it('survives a copy being put inside its own original', () => {
    const inside = parts(group)[0]!.id
    editor.moveInTree([copy], inside, 'above')
    const count = all().length
    editor.select([inside])
    editor.styleSelection({ fill: '#FF0000' })
    expect(all()).toHaveLength(count)
  })

  it('keeps the parts linked one by one after ungrouping the original', () => {
    const [box] = parts(group)
    editor.select([group])
    editor.ungroupSelection()
    expect(all().filter((e) => e.parent === copy)).toHaveLength(2)
    editor.select([box!.id])
    editor.styleSelection({ fill: '#FF0000' })
    expect(parts(copy)[0]!.fill).toBe('#FF0000')
  })
})

it('drops links to an original that is not in the drawing', () => {
  editor.addCopies([{ ...createElement('ellipse', { x: 0, y: 0, width: 10, height: 10 }), linkedTo: 'elsewhere' }])
  expect(all().at(-1)!.linkedTo).toBeNull()
})
