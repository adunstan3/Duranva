import { expect, it } from 'vitest'
import { Editor } from '../../src/renderer/src/editor/editor'
import { replaceMatches } from '../../src/renderer/src/editor/find'
import { createElement } from '../../src/renderer/src/scene/defaults'
import { elementsInOrder } from '../../src/renderer/src/scene/model'
import { parseElements } from '../../src/renderer/src/scene/validate'
import { cellAt, cellsFor, layoutTable, readCells, tableHeight, tidyCells, writeInto } from '../../src/renderer/src/text/table'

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
  // Its words need more than half, and the other column has some to spare.
  expect(columns[1]).toBeGreaterThan(220)
  expect(cells).toHaveLength(4)
})

it('keeps the columns still for as long as the words fit', () => {
  const widths = (...cells: string[]) => layoutTable(table([cells, ['', '', '', '']], 480)).columns
  for (const cells of [['', '', '', ''], ['a', '', '', ''], ['Radio', 'x', '', 'UHF']]) {
    for (const width of widths(...cells)) expect(width).toBeCloseTo(120)
  }
  // Then only as much as it needs, shared equally by the others.
  const grown = widths('Northern relay station', '', 'UHF', '')
  expect(grown[0]).toBeGreaterThan(120)
  expect(grown[1]).toBeCloseTo(grown[2]!)
  expect(grown[2]).toBeCloseTo(grown[3]!)
  expect(total(grown)).toBeCloseTo(480)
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

it('gets more cells the bigger it is drawn', () => {
  const size = (width: number, height: number) => {
    const cells = cellsFor({ x: 0, y: 0, width, height })
    return [cells.length, cells[0]!.length]
  }
  expect(size(20, 10)).toEqual([1, 1])
  expect(size(340, 150)).toEqual([4, 3])
  expect(size(680, 300)).toEqual([8, 6])
  expect(size(1e6, 1e6)).toEqual([500, 50])
})

it('fills in a block of cells, growing if it has to', () => {
  expect(writeInto([['a', 'b'], ['c', 'd']], { row: 1, column: 1 }, [['1', '2'], ['3', '4']])).toEqual([
    ['a', 'b', ''],
    ['c', '1', '2'],
    ['', '3', '4']
  ])
})

it('finds the cell at a point, also when turned', () => {
  const upright = { ...table([['a', 'b'], ['c', 'd']]), x: 0, y: 0, width: 200, height: 100 }
  expect(cellAt(upright, { x: 150, y: 20 })).toEqual({ row: 0, column: 1 })
  expect(cellAt({ ...upright, rotation: 180 }, { x: 150, y: 20 })).toEqual({ row: 1, column: 0 })
  expect(cellAt(upright, { x: 300, y: 20 })).toBeNull()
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
