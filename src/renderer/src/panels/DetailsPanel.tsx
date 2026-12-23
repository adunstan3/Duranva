import { useEditor } from '../editor/useEditor'
import { canMeasure, formatDistance, lengthOf } from '../scene/labels'

/** Facts about the selected object. */
export function DetailsPanel() {
  const { editor, state } = useEditor()
  const elements = editor.selectedElements()
  const [selected] = state.selection
  const element = state.selection.length === 1 && selected ? state.scene.elements[selected] : undefined
  const { scale } = state.scene.settings
  if (!element || element.kind === 'group') {
    return (
      <aside className="details" aria-label="Details">
        <p className="hint">{elements.length > 1 ? 'Select one object to see its details.' : 'Select an object to see its details.'}</p>
      </aside>
    )
  }
  const pixels = element.kind === 'coverage' ? element.width / 2 : lengthOf(element)
  return (
    <aside className="details" aria-label="Details">
      <h2>{element.name}</h2>
      {canMeasure(element) && (
        <section aria-label="Distance">
          <h3>{element.kind === 'coverage' ? 'Range' : 'Length'}</h3>
          {scale ? (
            <>
              <p className="measure">{formatDistance(pixels, scale)}</p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={element.showDistance}
                  onChange={(event) => editor.styleSelection({ showDistance: event.target.checked })}
                />
                Show on the drawing
              </label>
            </>
          ) : (
            <p className="hint">Set a map scale to see real distances.</p>
          )}
          <button type="button" className="wide-button" onClick={() => editor.openDialog('scale')}>
            {scale ? 'Change the map scale…' : 'Set the map scale…'}
          </button>
        </section>
      )}
      {!canMeasure(element) && <p className="hint">Select a line or coverage to measure it.</p>}
    </aside>
  )
}
