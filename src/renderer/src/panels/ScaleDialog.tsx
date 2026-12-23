import { useState } from 'react'
import { useEditor } from '../editor/useEditor'
import { formatDistance, lengthOf } from '../scene/labels'
import { distanceUnits, type DistanceUnit } from '../scene/settings'
import { Dialog } from './Dialog'

export function ScaleDialog() {
  const { editor, state } = useEditor()
  const { scale } = state.scene.settings
  const [line, ...others] = editor.selectedElements()
  const measured = line?.kind === 'arrow' && others.length === 0 ? lengthOf(line) : null
  const pixels = measured || 100
  const [distance, setDistance] = useState(scale ? String(Number((pixels * scale.perPixel).toPrecision(6))) : '')
  const [unit, setUnit] = useState<DistanceUnit>(scale?.unit ?? 'km')
  const close = () => editor.openDialog(null)
  const value = Number(distance)
  const isValid = distance.trim() !== '' && Number.isFinite(value) && value > 0

  return (
    <Dialog
      title="Map scale"
      onClose={close}
      footer={
        <>
          {scale && (
            <button
              type="button"
              onClick={() => {
                editor.changeSettings({ scale: null })
                close()
              }}
            >
              Remove scale
            </button>
          )}
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            disabled={!isValid}
            onClick={() => {
              editor.changeSettings({ scale: { perPixel: value / pixels, unit } })
              close()
            }}
          >
            Set scale
          </button>
        </>
      }
    >
      {measured ? (
        <p>How long is the selected line in real life?</p>
      ) : (
        <p>
          For the best result, draw a line between two places on your map that are a known distance apart, select it, and
          open this again. Or say what 100 pixels stand for:
        </p>
      )}
      <div className="scale-row">
        <span>{measured ? 'The selected line is' : '100 pixels are'}</span>
        <input type="number" aria-label="Distance" min={0} step="any" autoFocus value={distance} onChange={(event) => setDistance(event.target.value)} />
        <select aria-label="Unit" value={unit} onChange={(event) => setUnit(event.target.value as DistanceUnit)}>
          {Object.entries(distanceUnits).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {scale && <p className="hint">Now: 100 pixels are {formatDistance(100, scale)}.</p>}
    </Dialog>
  )
}
