import { centreOf, rotatePoint, type Bounds, type Point } from '../scene/geometry'
import type { SceneElement } from '../scene/model'
import { readableOn } from '../scene/settings'
import { lineSpacing, textWidth, wrapText } from './measure'

export type Cells = readonly (readonly string[])[]

export const maximumRows = 500
export const maximumColumns = 50

export const blankCells = (rows: number, columns: number): Cells =>
  Array.from({ length: rows }, () => Array.from({ length: columns }, () => ''))

/** Makes every row as long as the longest one, within the limits. */
export function tidyCells(cells: Cells): Cells {
  const rows = cells.slice(0, maximumRows)
  const columns = Math.min(maximumColumns, Math.max(1, ...rows.map((row) => row.length)))
  return rows.length > 0 ? rows.map((row) => Array.from({ length: columns }, (_, i) => row[i] ?? '')) : blankCells(1, columns)
}

/** Reads cells copied from a spreadsheet: tabs between columns, and quotes around cells with line breaks. */
export function readCells(text: string): Cells {
  const rows: string[][] = [[]]
  const pattern = /("(?:[^"]|"")*"(?=[\t\n]|$)|[^\t\n]*)(\t|\n|$)/g
  for (const [all, content, end] of text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').matchAll(pattern)) {
    if (!all && rows.at(-1)!.length > 0 && end === '') break
    const isQuoted = content!.length > 1 && content!.startsWith('"') && content!.endsWith('"')
    rows.at(-1)!.push(isQuoted ? content!.slice(1, -1).replaceAll('""', '"') : content!)
    if (end === '\n') rows.push([])
    if (end === '') break
  }
  return tidyCells(rows)
}

export interface CellPlace {
  readonly row: number
  readonly column: number
}

/** As many cells as fit comfortably in the box drawn for a new table. */
export const cellsFor = ({ width, height }: Bounds): Cells =>
  blankCells(Math.min(maximumRows, Math.max(1, Math.floor(height / 36))), Math.min(maximumColumns, Math.max(1, Math.floor(width / 110))))

/** Puts a block of cells into a table, which grows if they don't fit. */
export function writeInto(cells: Cells, { row, column }: CellPlace, block: Cells): Cells {
  const next = cells.map((line) => [...line])
  block.forEach((line, i) => {
    next[row + i] ??= []
    line.forEach((text, j) => (next[row + i]![column + j] = text))
  })
  // Skipped cells are holes, which this fills in.
  return tidyCells(next.map((line) => Array.from(line, (text) => text ?? '')))
}

export interface TableCell {
  readonly row: number
  readonly column: number
  readonly box: Bounds
  readonly text: string
  readonly lines: readonly string[]
  /** The top of the first line. */
  readonly textTop: number
  readonly style: SceneElement
}

export interface TableLayout {
  readonly columns: readonly number[]
  readonly rows: readonly number[]
  readonly cells: readonly TableCell[]
  readonly padding: { readonly x: number; readonly y: number }
}

/** The first row stands out: the border's colour behind bold letters. */
const headerStyle = (element: SceneElement): SceneElement => ({
  ...element,
  bold: true,
  fill: element.stroke,
  textColor: readableOn(element.stroke)
})

const paddingOf = ({ fontSize }: SceneElement) => ({ x: fontSize * 0.5, y: fontSize * 0.3 })

/**
 * Every column is equally wide until the words in one no longer fit. It then takes room from the
 * others, as far as they can spare it.
 */
function columnWidths(element: SceneElement): number[] {
  const { cells, width, fontSize, hasHeader } = element
  const { x: padding } = paddingOf(element)
  const header = headerStyle(element)
  const wanted = cells[0]!.map((_, column) =>
    Math.max(
      fontSize * 2,
      ...cells.map((row, i) => {
        const lines = row[column]!.split('\n').map((line) => textWidth(line, hasHeader && i === 0 ? header : element))
        // The extra bit is for rounding.
        return Math.max(...lines) + padding * 2 + 1
      })
    )
  )
  const given = [...wanted]
  let room = width
  if (wanted.reduce((sum, size) => sum + size, 0) <= width) {
    // The widest first: whatever they need beyond an equal share is taken from the rest.
    const widest = wanted.map((size, i) => ({ size, i })).sort((a, b) => b.size - a.size)
    widest.forEach(({ size, i }, done) => {
      given[i] = Math.max(size, room / (widest.length - done))
      room -= given[i]!
    })
    return given
  }
  const bySize = wanted.map((size, i) => ({ size, i })).sort((a, b) => a.size - b.size)
  bySize.forEach(({ size, i }, done) => {
    given[i] = Math.min(size, room / (bySize.length - done))
    room -= given[i]!
  })
  const total = given.reduce((sum, size) => sum + size, 0)
  return given.map((size) => (size * width) / total)
}

function wrapCells(element: SceneElement, columns: readonly number[]): string[][][] {
  const padding = paddingOf(element)
  const header = headerStyle(element)
  return element.cells.map((row, i) =>
    row.map((text, column) =>
      wrapText(text, Math.max(1, columns[column]! - padding.x * 2), (part) => textWidth(part, element.hasHeader && i === 0 ? header : element))
    )
  )
}

const rowHeights = (element: SceneElement, wrapped: readonly string[][][]) =>
  wrapped.map((row) => Math.max(...row.map((lines) => lines.length)) * element.fontSize * lineSpacing + paddingOf(element).y * 2)

const sum = (sizes: readonly number[]) => sizes.reduce((total, size) => total + size, 0)

/** The least height that fits all the words. */
export const tableHeight = (element: SceneElement): number => sum(rowHeights(element, wrapCells(element, columnWidths(element))))

/** A change to a table's words. Rows that were made roomier stay that way. */
export function changeCells(table: SceneElement, cells: Cells, hasHeader = table.hasHeader) {
  const roomier = Math.max(0, table.height - tableHeight(table))
  return { cells, hasHeader, height: tableHeight({ ...table, cells, hasHeader }) + roomier }
}

/** The cell at a point on the canvas. */
export function cellAt(table: SceneElement, point: Point): CellPlace | null {
  const { x, y } = rotatePoint(point, centreOf(table), -table.rotation)
  const cell = layoutTable(table).cells.find(({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height)
  return cell ? { row: cell.row, column: cell.column } : null
}

const cache = new WeakMap<SceneElement, TableLayout>()

export function layoutTable(element: SceneElement): TableLayout {
  const cached = cache.get(element)
  if (cached) return cached
  const columns = columnWidths(element)
  const wrapped = wrapCells(element, columns)
  const natural = rowHeights(element, wrapped)
  const spare = Math.max(0, element.height - sum(natural)) / natural.length
  const rows = natural.map((height) => height + spare)
  const padding = paddingOf(element)
  const header = headerStyle(element)
  const cells = wrapped.flatMap((row, i) =>
    row.map((lines, column): TableCell => {
      const box = {
        x: element.x + sum(columns.slice(0, column)),
        y: element.y + sum(rows.slice(0, i)),
        width: columns[column]!,
        height: rows[i]!
      }
      const free = box.height - padding.y * 2 - lines.length * element.fontSize * lineSpacing
      const down = element.verticalAlign === 'top' ? 0 : element.verticalAlign === 'middle' ? free / 2 : free
      const style = element.hasHeader && i === 0 ? header : element
      return { row: i, column, box, text: element.cells[i]![column]!, lines, textTop: box.y + padding.y + down, style }
    })
  )
  const layout = { columns, rows, cells, padding }
  cache.set(element, layout)
  return layout
}
