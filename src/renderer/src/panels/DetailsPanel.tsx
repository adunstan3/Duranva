import { useEditor } from '../editor/useEditor'
import { canMeasure, formatDistance, lengthOf } from '../scene/labels'
import { mastersIn } from '../scene/masters'
import type { DataField, SceneElement } from '../scene/model'
import { LiveInput } from './properties/LiveInput'

/** Field names that suit radios, offered while typing. */
const suggestions = ['Frequency', 'Band', 'Power', 'Callsign', 'Bandwidth', 'Gain', 'Modulation', 'Encryption', 'Unit', 'Status']

function DataFields({ element }: { element: SceneElement }) {
  const { editor } = useEditor()
  const { data, showData } = element
  const change = (next: readonly DataField[]) => editor.styleSelection({ data: next })
  const edit = (index: number, patch: Partial<DataField>) =>
    change(data.map((field, i) => (i === index ? { ...field, ...patch } : field)))

  return (
    <section aria-label="Object data">
      <h3>Object data</h3>
      {data.length === 0 && <p className="hint">Keep facts such as a frequency, power or callsign with this object.</p>}
      <datalist id="field-names">
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {data.map((field, i) => (
        <div key={i} className="data-row">
          <LiveInput type="text" aria-label={`Field ${i + 1} name`} placeholder="Name" list="field-names" maxLength={200} value={field.name} onCommit={(name) => edit(i, { name })} />
          <LiveInput type="text" aria-label={`Field ${i + 1} value`} placeholder="Value" maxLength={2000} value={field.value} onCommit={(value) => edit(i, { value })} />
          <button type="button" aria-label={`Remove field ${i + 1}`} title="Remove" onClick={() => change(data.filter((_, other) => other !== i))}>
            ×
          </button>
        </div>
      ))}
      <button type="button" className="wide-button" onClick={() => change([...data, { name: '', value: '' }])}>
        Add field
      </button>
      {element.kind !== 'text' && element.kind !== 'table' && data.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={showData} onChange={(event) => editor.styleSelection({ showData: event.target.checked })} />
          Show on the drawing
        </label>
      )}
    </section>
  )
}

/** Which master a page uses, or what a master can do. */
function PageFields({ page }: { page: SceneElement }) {
  const { editor, state } = useEditor()
  const masters = mastersIn(state.scene)
  const current = masters.some((e) => e.id === page.master) ? page.master! : ''
  return (
    <section aria-label="Section">
      <h3>Master section</h3>
      {!page.isMaster && masters.length > 0 && (
        <label className="stacked">
          This section uses
          <select value={current} onChange={(event) => editor.styleSelection({ master: event.target.value || null })}>
            <option value="">No master</option>
            {masters.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {!page.isMaster && masters.length === 0 && (
        <button type="button" className="wide-button" onClick={() => editor.addMaster()}>
          Add a master section
        </button>
      )}
      <label className="check">
        <input type="checkbox" checked={page.isMaster} onChange={(event) => editor.setMaster(page.id, event.target.checked)} />
        This is a master section
      </label>
      {page.isMaster && (
        <p className="hint">
          What you put here appears behind every section that uses it. Write {'{page}'}, {'{pages}'} or {'{title}'} to fill in
          the section&apos;s number, how many there are or its name. Masters aren&apos;t exported.
        </p>
      )}
    </section>
  )
}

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
      {element.kind === 'section' && <PageFields page={element} />}
      <DataFields key={element.id} element={element} />
    </aside>
  )
}
