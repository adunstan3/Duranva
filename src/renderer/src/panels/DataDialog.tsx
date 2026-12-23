import { useEditor } from '../editor/useEditor'
import type { DataField, SceneElement } from '../scene/model'
import { Dialog } from './Dialog'
import { LiveInput } from './properties/LiveInput'

/** Field names that suit radios, offered while typing. */
const suggestions = ['Frequency', 'Band', 'Power', 'Callsign', 'Bandwidth', 'Gain', 'Modulation', 'Encryption', 'Unit', 'Status']

/** Facts kept with an object. */
export function DataDialog({ element }: { element: SceneElement }) {
  const { editor } = useEditor()
  const { data, showData } = element
  const change = (next: readonly DataField[]) => editor.styleSelection({ data: next })
  const edit = (index: number, patch: Partial<DataField>) =>
    change(data.map((field, i) => (i === index ? { ...field, ...patch } : field)))

  return (
    <Dialog title={`Data of ${element.name}`} onClose={() => editor.openDialog(null)}>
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
    </Dialog>
  )
}
