import { useEffect, useRef, type KeyboardEvent } from 'react'
import { toScreen, type Camera } from '../editor/camera'
import { useEditor } from '../editor/useEditor'
import { centreOf } from '../scene/geometry'
import type { SceneElement } from '../scene/model'
import { fontStack } from '../text/fonts'
import { lineSpacing } from '../text/measure'
import { layoutTable, readCells, type CellPlace } from '../text/table'
import type { MenuPosition } from '../panels/ContextMenu'

interface Props {
  table: SceneElement
  place: CellPlace
  camera: Camera
  onMenu: (position: MenuPosition) => void
}

/** A text field laid over one cell of a table. Clicking another cell, Tab and Enter move it. */
export function CellEditor({ table, place, camera, onMenu }: Props) {
  const { editor } = useEditor()
  const field = useRef<HTMLTextAreaElement>(null)
  const { row, column } = place
  const { cells, padding } = layoutTable(table)
  const { box, text, textTop, style } = cells.find((cell) => cell.row === row && cell.column === column)!
  const [rows, columns] = [table.cells.length, table.cells[0]!.length]
  const { x, y } = toScreen(camera, box)
  const centre = centreOf(toScreen(camera, table))

  useEffect(() => {
    field.current!.focus()
    field.current!.select()
  }, [row, column])

  useEffect(() => {
    // The settings bar can have the focus instead. Then a click anywhere but on the table ends the typing.
    const onPointerDown = (event: PointerEvent) => {
      const isInside = (event.target as Element).closest(`.text-editor, .properties, .colour-picker, [data-element-id="${table.id}"]`)
      if (document.activeElement !== field.current && !isInside) editor.finishEditing()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [editor, table.id])

  const finish = () => {
    editor.finishEditing()
    document.querySelector<SVGSVGElement>('.canvas')?.focus()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      event.preventDefault()
      const next = row * columns + column + (event.shiftKey ? -1 : 1)
      if (next < 0) return
      // As in other programs, Tab in the last cell starts a new row.
      if (next === rows * columns) editor.writeCells({ row: rows, column: 0 }, [['']])
      editor.editCell({ row: Math.floor(next / columns), column: next % columns })
    } else if (event.key === 'Escape' || (event.key === 'Enter' && event.ctrlKey)) {
      event.preventDefault()
      finish()
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (row + 1 < rows) editor.editCell({ row: row + 1, column })
      else finish()
    }
  }

  return (
    <div
      className="text-frame"
      style={{
        transform: `translate(${centre.x}px, ${centre.y}px) rotate(${table.rotation}deg) translate(${x - centre.x}px, ${y - centre.y}px) scale(${camera.zoom})`
      }}
    >
      <textarea
        ref={field}
        className="text-editor cell-editor"
        aria-label={`Row ${row + 1}, column ${column + 1}`}
        spellCheck={false}
        value={text}
        onChange={(event) => editor.setEditingText(event.target.value)}
        onBlur={(event) => !event.relatedTarget?.closest('.properties') && editor.finishEditing()}
        onPaste={(event) => {
          const pasted = event.clipboardData.getData('text/plain')
          if (!/[\t\n]/.test(pasted.trimEnd())) return
          event.preventDefault()
          editor.writeCells(place, readCells(pasted))
        }}
        onKeyDown={onKeyDown}
        onContextMenu={(event) => {
          event.preventDefault()
          editor.finishEditing()
          editor.pointAtCell(table.id, place)
          onMenu({ x: event.clientX, y: event.clientY })
        }}
        style={{
          width: box.width,
          height: box.height,
          padding: `${textTop - box.y}px ${padding.x}px 0`,
          color: style.textColor,
          caretColor: style.textColor,
          fontFamily: fontStack(style.fontFamily),
          fontSize: style.fontSize,
          fontWeight: style.bold ? 700 : 400,
          fontStyle: style.italic ? 'italic' : 'normal',
          lineHeight: `${style.fontSize * lineSpacing}px`,
          textAlign: style.align,
          textDecoration: [style.underline && 'underline', style.strikethrough && 'line-through'].filter(Boolean).join(' ') || 'none'
        }}
      />
    </div>
  )
}
