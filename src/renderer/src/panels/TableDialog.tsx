import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../editor/useEditor'
import type { SceneElement } from '../scene/model'
import { maximumColumns, maximumRows, readCells, tidyCells, type Cells } from '../text/table'
import { Dialog } from './Dialog'

/** Fills in a table like a small spreadsheet. */
export function TableDialog({ table }: { table: SceneElement }) {
  const { editor } = useEditor()
  const [cells, setCells] = useState<Cells>(table.cells)
  const [hasHeader, setHasHeader] = useState(table.hasHeader)
  const grid = useRef<HTMLTableElement>(null)
  const close = () => editor.openDialog(null)
  const columns = cells[0]!.length

  const focus = (row: number, column: number) => {
    grid.current!.querySelector<HTMLTextAreaElement>(`[data-cell="${row} ${column}"]`)?.focus()
  }

  // An opened window puts the cursor on its first button, so this moves it to the first cell.
  useEffect(() => focus(0, 0), [])

  /** Writes a block of cells, making the table bigger if it doesn't fit. */
  const write = (row: number, column: number, block: Cells) => {
    const next = cells.map((line) => [...line])
    block.forEach((line, i) => {
      next[row + i] ??= []
      line.forEach((text, j) => (next[row + i]![column + j] = text))
    })
    // Skipped cells are holes, which this fills in.
    setCells(tidyCells(next.map((line) => Array.from(line, (text) => text ?? ''))))
  }

  return (
    <Dialog
      title="Table"
      onClose={close}
      wide
      footer={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              editor.changeTable(table.id, cells, hasHeader)
              close()
            }}
          >
            Done
          </button>
        </>
      }
    >
      <p className="hint">You can paste cells straight from Excel. Press Enter for the cell below, or Shift+Enter for a new line.</p>
      <div className="table-tools">
        <button type="button" disabled={cells.length >= maximumRows} onClick={() => setCells([...cells, cells[0]!.map(() => '')])}>
          Add row
        </button>
        <button type="button" disabled={columns >= maximumColumns} onClick={() => setCells(cells.map((row) => [...row, '']))}>
          Add column
        </button>
        <label className="check">
          <input type="checkbox" checked={hasHeader} onChange={(event) => setHasHeader(event.target.checked)} />
          First row is a heading
        </label>
      </div>
      <div className="table-grid">
        <table ref={grid}>
          <thead>
            <tr>
              {cells[0]!.map((_, column) => (
                <th key={column}>
                  <button
                    type="button"
                    aria-label={`Remove column ${column + 1}`}
                    title="Remove this column"
                    disabled={columns === 1}
                    onClick={() => setCells(cells.map((row) => row.toSpliced(column, 1)))}
                  >
                    ×
                  </button>
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {cells.map((line, row) => (
              <tr key={row} className={hasHeader && row === 0 ? 'heading' : undefined}>
                {line.map((text, column) => (
                  <td key={column}>
                    <textarea
                      aria-label={`Row ${row + 1}, column ${column + 1}`}
                      data-cell={`${row} ${column}`}
                      rows={Math.min(6, text.split('\n').length)}
                      value={text}
                      onChange={(event) => write(row, column, [[event.target.value]])}
                      onPaste={(event) => {
                        const pasted = event.clipboardData.getData('text/plain')
                        if (!/[\t\n]/.test(pasted.trimEnd())) return
                        event.preventDefault()
                        write(row, column, readCells(pasted))
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' || event.shiftKey) return
                        event.preventDefault()
                        focus(row + 1, column)
                      }}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    aria-label={`Remove row ${row + 1}`}
                    title="Remove this row"
                    disabled={cells.length === 1}
                    onClick={() => setCells(cells.toSpliced(row, 1))}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  )
}
