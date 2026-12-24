import { useEditor } from '../../editor/useEditor'
import { Field } from './Field'

const flips = [
  { axis: 'x', label: 'Flip horizontally', path: 'M12 3v18M9 7v10H3zM15 7v10h6z' },
  { axis: 'y', label: 'Flip vertically', path: 'M3 12h18M7 9h10V3zM7 15h10v6z' }
] as const

/** Mirrors the selected images. */
export function FlipButtons() {
  const { editor } = useEditor()
  return (
    <Field label="Flip">
      {flips.map(({ axis, label, path }) => (
        <button key={axis} type="button" aria-label={label} title={label} onClick={() => editor.flipImages(axis)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={path} />
          </svg>
        </button>
      ))}
    </Field>
  )
}
