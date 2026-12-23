import { useMemo, useRef } from 'react'
import { ShapeView } from '../canvas/ShapeView'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { pictureTarget } from '../export/targets'
import { addPack, packOwnItems, removeOwnItem, useOwnItems, type OwnItem } from '../library/ownItems'
import { sceneFromElements } from '../scene/validate'
import { symbolType } from './symbolType'

export const ownPrefix = 'own/'

function OwnTile({ item }: { item: OwnItem }) {
  const { editor } = useEditor()
  const { session } = useSession()
  const target = useMemo(() => pictureTarget(sceneFromElements(item.elements), item.name), [item])
  if (!target) return null
  const { x, y, width, height } = target.bounds
  return (
    <div className="own-tile">
      <button
        type="button"
        className="tile"
        aria-label={item.name}
        title={`${item.name}. Click to add, or drag it to the canvas.`}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData(symbolType, ownPrefix + item.id)
        }}
        onClick={() => editor.addCopies(item.elements)}
      >
        <svg viewBox={`${x} ${y} ${width} ${height}`} aria-hidden="true">
          {target.elements.map((element) => (
            <ShapeView key={element.id} element={element} />
          ))}
        </svg>
        <span>{item.name}</span>
      </button>
      <button
        type="button"
        className="remove"
        aria-label={`Remove ${item.name} from the library`}
        title="Remove from the library. Drawings that use it don't change."
        onClick={() => removeOwnItem(item.id).catch(session.report)}
      >
        ×
      </button>
    </div>
  )
}

/** Items the user has saved, with ways to share them. */
export function OwnLibrary({ matches }: { matches: (text: string) => boolean }) {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const items = useOwnItems()
  const picker = useRef<HTMLInputElement>(null)
  const shown = items.filter((item) => matches(`${item.name} my own library`))
  if (shown.length === 0 && items.length > 0) return null

  const share = async () => {
    const result = await window.duranva.exportFiles('drvapack', [{ name: 'Duranva library', data: await packOwnItems() }])
    if (result.status === 'failed') throw new Error(result.message)
    if (result.status === 'done') session.tell(`Library saved to ${result.path}`)
  }

  return (
    <details open>
      <summary>My library</summary>
      {items.length === 0 && <p className="hint">Select something on the canvas and save it here to use again.</p>}
      <div className="own-tiles">
        {shown.map((item) => (
          <OwnTile key={item.id} item={item} />
        ))}
      </div>
      <div className="own-actions">
        <button type="button" disabled={state.selection.length === 0} onClick={() => editor.openDialog('save-item')}>
          Save selection…
        </button>
        <button type="button" title="Add items from a pack that someone sent you" onClick={() => picker.current!.click()}>
          Add pack…
        </button>
        <button type="button" disabled={items.length === 0} title="Save all your items to one file for others" onClick={() => share().catch(session.report)}>
          Share…
        </button>
      </div>
      <input
        ref={picker}
        type="file"
        aria-label="Library pack"
        accept=".drvapack"
        hidden
        onChange={(event) => {
          const file = event.target.files![0]
          event.target.value = ''
          if (!file) return
          file
            .arrayBuffer()
            .then((data) => addPack(new Uint8Array(data)))
            .then((count) => session.tell(`Added ${count} ${count === 1 ? 'item' : 'items'} to your library.`))
            .catch(() => session.report("That file isn't a Duranva library pack, or it's damaged."))
        }}
      />
    </details>
  )
}
