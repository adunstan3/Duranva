import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { pageTargets, pictureTarget } from '../../src/renderer/src/export/targets'

it('exports a page with only what is on it', () => {
  const editor = new Editor()
  editor.addShape('section', { x: 10, y: 10, width: 300, height: 200 })
  editor.addShape('rectangle', { x: 20, y: 20, width: 50, height: 50 })
  editor.addShape('ellipse', { x: 500, y: 20, width: 50, height: 50 })
  const { scene } = editor.getState()
  const [page] = pageTargets(scene)
  expect(page!.bounds).toEqual({ x: 10, y: 10, width: 300, height: 200 })
  expect(page!.elements.map((e) => e.name)).toEqual(['Section 1', 'Rectangle 1'])
  expect(pictureTarget(scene, 'All')!.elements).toHaveLength(3)
})

it('leaves room for borders and the classification, and leaves out hidden things', () => {
  const editor = new Editor()
  editor.addShape('rectangle', { x: 0, y: 0, width: 100, height: 100 })
  editor.styleSelection({ strokeWidth: 10 })
  editor.addShape('ellipse', { x: 500, y: 0, width: 50, height: 50 })
  editor.toggleFlag('hidden')
  expect(pictureTarget(editor.getState().scene, 'All')!.bounds).toEqual({ x: -5, y: -5 - 14, width: 110, height: 110 + 28 })
  expect(pictureTarget(new Editor().getState().scene, 'All')).toBeNull()
})
