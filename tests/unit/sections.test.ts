import { beforeEach, expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { elementsInOrder, type SceneElement } from '../../src/renderer/src/scene/model'
import { parseElements, sceneFromElements } from '../../src/renderer/src/scene/validate'

let editor: Editor
const all = () => elementsInOrder(editor.getState().scene)
const find = (name: string): SceneElement => all().find((e) => e.name === name)!
const homeOf = (name: string) => all().find((e) => e.id === find(name).parent)?.name ?? null
const move = (name: string, x: number, y = 0) => {
  editor.select([find(name).id])
  editor.moveSelection({ x, y })
}

beforeEach(() => {
  editor = new Editor()
  editor.setView({ width: 1000, height: 800 })
  editor.addShape('rectangle', { x: 50, y: 50, width: 100, height: 100 })
  editor.addShape('section', { x: 0, y: 0, width: 400, height: 300 })
  editor.addShape('ellipse', { x: 500, y: 50, width: 100, height: 100 })
})

it('takes in what it is drawn over, and stays behind everything else', () => {
  expect(all().map((e) => e.name)).toEqual(['Section 1', 'Rectangle 1', 'Ellipse 1'])
  expect(homeOf('Rectangle 1')).toBe('Section 1')
  expect(homeOf('Ellipse 1')).toBeNull()
})

it('carries its contents, but not things it passes over', () => {
  move('Section 1', 450)
  expect(find('Rectangle 1').x).toBe(500)
  expect(homeOf('Ellipse 1')).toBeNull()
  editor.undo()
  expect(find('Rectangle 1').x).toBe(50)
})

it('gains and loses things as they are moved, in one undo step', () => {
  const before = editor.getState().scene
  move('Ellipse 1', -300)
  expect(homeOf('Ellipse 1')).toBe('Section 1')
  editor.undo()
  expect(editor.getState().scene).toEqual(before)
  editor.redo()
  move('Ellipse 1', 300)
  expect(homeOf('Ellipse 1')).toBeNull()
})

it('resizes and recolours without touching its contents', () => {
  editor.select([find('Section 1').id])
  editor.setPreview({ [find('Section 1').id]: { width: 700 } })
  editor.commitPreview()
  editor.styleSelection({ fill: '#FF0000' })
  expect(homeOf('Ellipse 1')).toBe('Section 1')
  expect(find('Rectangle 1')).toMatchObject({ x: 50, width: 100, fill: '#C1D2DE' })
})

it('adds pages side by side, and copies them whole', () => {
  editor.addPage('slide')
  expect(find('Section 2')).toMatchObject({ x: 480, y: 0, width: 1280, height: 720 })
  // It opened over the ellipse, so the ellipse is now on it.
  expect(homeOf('Ellipse 1')).toBe('Section 2')
  editor.duplicateSelection()
  expect(find('Section 3').x).toBe(480 + 1280 + 80)
  expect(homeOf('Ellipse 2')).toBe('Section 3')
})

it('never ends up inside something else', () => {
  editor.addPage('slide')
  editor.selectAll()
  editor.groupSelection()
  expect(all().some((e) => e.kind === 'group')).toBe(false)
  editor.moveInTree([find('Section 2').id], find('Section 1').id, 'inside')
  expect(homeOf('Section 2')).toBeNull()
  const nested = all().map((e) => (e.name === 'Section 2' ? { ...e, parent: find('Section 1').id } : e))
  const { elements } = sceneFromElements(parseElements(nested))
  expect(elements[find('Section 2').id]!.parent).toBeNull()
})
