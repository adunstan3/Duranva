import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { resizePatches } from '../../src/renderer/src/editor/transform'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { layoutText, wrapText } from '../../src/renderer/src/text/layout'

const wrap = (text: string, letters: number) => wrapText(text, letters, (t) => t.length)

it('wraps between words and keeps typed line breaks', () => {
  expect(wrap('the quick brown fox', 9)).toEqual(['the quick', 'brown fox'])
  expect(wrap('one\n\ntwo', 9)).toEqual(['one', '', 'two'])
  expect(wrap('', 9)).toEqual([''])
})

it('breaks words that are longer than a line without losing letters', () => {
  expect(wrap('a triangulation b', 5)).toEqual(['a', 'trian', 'gulat', 'ion b'])
  expect(wrap('abc', 0)).toEqual(['a', 'b', 'c'])
})

it('ignores a style change that changes nothing', () => {
  const editor = new Editor()
  editor.addShape('rectangle', { x: 0, y: 0, width: 10, height: 10 })
  editor.styleSelection({ opacity: 1 })
  editor.undo()
  expect(editor.getState().canUndo).toBe(false)
})

it('changes a text box height with its font size', () => {
  const editor = new Editor()
  editor.startNewText({ x: 0, y: 0 }, 1000)
  editor.setEditingText('hello')
  editor.finishEditing()
  editor.styleSelection({ fontSize: 50 })
  expect(editor.selectedElements()[0]?.height).toBe(60)
})

it('keeps a text box taller than its words when it was made so', () => {
  const editor = new Editor()
  editor.startNewText({ x: 0, y: 0 }, 1000)
  editor.setEditingText('hello')
  editor.finishEditing()
  const size = () => editor.selectedElements()[0]!
  const resize = (handle: 's' | 'n', y: number) => {
    editor.setPreview(resizePatches([size()], size(), handle, { x: 0, y }, false))
    editor.commitPreview()
  }
  const bottom = () => size().y + size().height
  resize('s', 100)
  const tall = size().height
  editor.styleSelection({ fontSize: 20 })
  expect(size().height).toBe(tall)
  // Dragging the top past the bottom stops at the words.
  const before = bottom()
  resize('n', 500)
  expect(size().height).toBeCloseTo(24)
  expect(bottom()).toBeCloseTo(before)
  editor.styleSelection({ fontSize: 10 })
  expect(size().height).toBeCloseTo(12)
})

it('numbers the paragraphs of a list, and wraps beside the numbers', () => {
  // Letters are 10 wide here.
  const box = { ...createElement('text', { x: 0, y: 0, width: 128, height: 0 }), fontSize: 20, text: 'one two three\n\nfour', list: 'number' as const }
  const { lines, markers, indent } = layoutText(box)
  expect(indent).toBe(28)
  expect(lines).toEqual(['one two', 'three', '', 'four'])
  expect(markers.filter((marker) => !marker.isEmpty)).toEqual([
    { text: '1.', line: 0, x: 0, isEmpty: false },
    { text: '2.', line: 3, x: 0, isEmpty: false }
  ])
  // Bullets stay beside centred words.
  const centred = layoutText({ ...box, list: 'bullet', align: 'center', text: 'four' })
  expect(centred.markers).toEqual([{ text: '•', line: 0, x: (128 - centred.indent - 40) / 2, isEmpty: false }])
})
