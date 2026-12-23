import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { replaceMatches } from '../../src/renderer/src/editor/find'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { elementsInOrder } from '../../src/renderer/src/scene/model'
import { parseElements } from '../../src/renderer/src/scene/validate'
import { layoutTable, readCells, tableHeight, tidyCells } from '../../src/renderer/src/text/table'

const table = (cells: readonly (readonly string[])[], width = 400) => ({
  ...createElement('table', { x: 10, y: 20, width, height: 0 }, 'Table 1'),
  cells
})
const total = (sizes: readonly number[]) => sizes.reduce((a, b) => a + b, 0)

it('reads cells copied from a spreadsheet', () => {
  expect(readCells('Name\tBand\r\nAlpha\tUHF\r\n')).toEqual([['Name', 'Band'], ['Alpha', 'UHF']])
  expect(readCells('a\t"two\nlines ""here"""\nb')).toEqual([['a', 'two\nlines "here"'], ['b', '']])
  expect(readCells('\t\nx\t')).toEqual([['', ''], ['x', '']])
  expect(readCells('5" pipe\t6')).toEqual([['5" pipe', '6']])
  expect(readCells('')).toEqual([['']])
})

it('gives wide columns more room and always fills the width', () => {
  const { columns, rows, cells } = layoutTable({ ...table([['No', 'Description of the equipment'], ['1', 'Radio']]), height: 200 })
  expect(total(columns)).toBeCloseTo(400)
  expect(total(rows)).toBeCloseTo(200)
  expect(columns[1]).toBeGreaterThan(columns[0]! * 2)
  expect(cells).toHaveLength(4)
})

it('wraps long words into taller rows when there is no room', () => {
  const wide = tableHeight(table([['Frequency plan for the northern relay']], 600))
  expect(tableHeight(table([['Frequency plan for the northern relay']], 100))).toBeGreaterThan(wide * 2)
})

it('is never shorter than its words, and keeps extra room when rows are added', () => {
  const editor = new Editor()
  editor.addTable([['a', 'b'], ['c', 'd']])
  const now = () => elementsInOrder(editor.getState().scene)[0]!
  const natural = now().height
  editor.styleSelection({ height: 5 })
  expect(now().height).toBe(natural)
  editor.styleSelection({ height: natural + 50 })
  editor.changeTable(now().id, [...now().cells, ['e', 'f']], true)
  expect(now().height).toBeCloseTo(natural * 1.5 + 50)
})

it('keeps rows equally long and refuses damaged ones', () => {
  expect(tidyCells([['a'], ['b', 'c']])).toEqual([['a', ''], ['b', 'c']])
  const good = table([['a', 'b']])
  expect(parseElements([good])[0]!.cells).toEqual([['a', 'b']])
  for (const cells of [[['a'], ['b', 'c']], [[1]], [], 'x', [[]]]) {
    expect(parseElements([{ ...good, cells }])[0]!.cells).toHaveLength(3)
  }
})

it('takes part in find and replace', () => {
  expect(replaceMatches(table([['UHF', 'uhf radio']]), 'uhf', 'VHF', { matchCase: false }).cells).toEqual([['VHF', 'VHF radio']])
})
