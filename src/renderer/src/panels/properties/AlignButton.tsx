import { unitsIn, type Alignment, type Direction } from '../../editor/align'
import { useEditor } from '../../editor/useEditor'
import { usePopover } from '../usePopover'
import { Field } from './Field'

const alignments: { value: Alignment; label: string; icon: string }[] = [
  { value: 'left', label: 'Line up left edges', icon: 'M4 3v18M8 6h12v4H8zM8 14h7v4H8z' },
  { value: 'centre', label: 'Line up centres', icon: 'M12 3v3m0 4v4m0 4v3M5 6h14v4H5zM8 14h8v4H8z' },
  { value: 'right', label: 'Line up right edges', icon: 'M20 3v18M4 6h12v4H4zM9 14h7v4H9z' },
  { value: 'top', label: 'Line up tops', icon: 'M3 4h18M6 8v12h4V8zM14 8v7h4V8z' },
  { value: 'middle', label: 'Line up middles', icon: 'M3 12h3m4 0h4m4 0h3M6 5v14h4V5zM14 8v8h4V8z' },
  { value: 'bottom', label: 'Line up bottoms', icon: 'M3 20h18M6 4v12h4V4zM14 9v7h4V9z' }
]
const directions: { value: Direction; label: string; icon: string }[] = [
  { value: 'horizontal', label: 'Space evenly across', icon: 'M4 4v16M20 4v16M9 8h6v8H9z' },
  { value: 'vertical', label: 'Space evenly down', icon: 'M4 4h16M4 20h16M8 9v6h8V9z' }
]

export function AlignButton() {
  const { editor, state } = useEditor()
  const { open, setOpen, root } = usePopover()
  const count = unitsIn(state.scene, state.selection).length
  if (count < 2) return null

  const button = (label: string, icon: string, disabled: boolean, onClick: () => void) => (
    <button key={label} type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={icon} />
      </svg>
    </button>
  )
  return (
    <Field label="Arrange">
      <div className="popover-root" ref={root}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          Align
        </button>
        {open && (
          <div className="popover align-menu" role="dialog" aria-label="Align">
            {alignments.map(({ value, label, icon }) => button(label, icon, false, () => editor.alignSelection(value)))}
            {directions.map(({ value, label, icon }) =>
              button(label, icon, count < 3, () => editor.distributeSelection(value))
            )}
          </div>
        )}
      </div>
    </Field>
  )
}
