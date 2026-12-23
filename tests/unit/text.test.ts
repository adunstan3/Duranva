import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { wrapText } from '../../src/renderer/src/text/layout'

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
