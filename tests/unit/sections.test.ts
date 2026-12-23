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
  // Beyond the loose ellipse, which ends at 600.
  expect(find('Section 2')).toMatchObject({ x: 680, y: 0, width: 1280, height: 720 })
  expect(homeOf('Ellipse 1')).toBeNull()
  move('Ellipse 1', 300)
  expect(homeOf('Ellipse 1')).toBe('Section 2')
  editor.select([find('Section 2').id])
  editor.duplicateSelection()
  expect(find('Section 3').x).toBe(680 + 1280 + 80)
  expect(homeOf('Ellipse 2')).toBe('Section 3')
})

it('puts the first page beside loose shapes, and further ones past each of them', () => {
  editor = new Editor()
  editor.setView({ width: 1000, height: 800 })
  editor.addPage('slide')
  const first = find('Section 1')
  editor.undo()
  // With nothing in the way, a page opens in the middle of the view.
  expect(first).toMatchObject({ x: -140, y: 40 })
  editor.addShape('rectangle', { x: 400, y: 300, width: 200, height: 100 })
  editor.addShape('ellipse', { x: 2200, y: 300, width: 100, height: 100 })
  editor.addShape('ellipse', { x: 3000, y: 5000, width: 100, height: 100 })
  editor.setView({ width: 1000, height: 800 })
  editor.addPage('slide')
  editor.addPage('slide')
  const pages = all().filter((e) => e.kind === 'section')
  expect(pages.map((e) => e.x).sort((a, b) => a - b)).toEqual([680, 2380])
  expect(all().every((e) => e.parent === null)).toBe(true)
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
