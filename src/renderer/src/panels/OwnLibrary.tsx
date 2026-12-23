import { useRef } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { elementsInOrder } from '../scene/model'
import { addPack, packOwnItems, removeOwnItem, useOwnItems, type OwnItem } from '../library/ownItems'
import { symbolType } from './symbolType'
import { Thumbnail } from './Thumbnail'
import { useFavouriteMenu } from './FavouriteMenu'

export const ownPrefix = 'own/'

export function OwnTile({ item }: { item: OwnItem }) {
  const { onContextMenu, menu } = useFavouriteMenu(ownPrefix + item.id)
  const { editor } = useEditor()
  const { session } = useSession()
  return (
    <div className="own-tile">
      <button
        type="button"
        className="tile"
        aria-label={item.name}
        title={`${item.name}. Click to add, or drag it to the canvas. Right-click for favourites.`}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData(symbolType, ownPrefix + item.id)
        }}
        onClick={() => editor.addCopies(elementsInOrder(item.scene))}
        onContextMenu={onContextMenu}
      >
        <Thumbnail scene={item.scene} />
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
      {menu}
    </div>
  )
}

/** Items the user has saved, with ways to share them. */
export function OwnLibrary({ matches }: { matches: (text: string) => boolean }) {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const items = useOwnItems()
  const picker = useRef<HTMLInputElement>(null)
  const shown = items.filter((item) => !item.isTemplate && matches(`${item.name} my own library`))
  const isEmpty = !items.some((item) => !item.isTemplate)
  if (shown.length === 0 && !isEmpty) return null

  const share = async () => {
    const result = await window.duranva.exportFiles('drvapack', [{ name: 'Duranva library', data: await packOwnItems() }])
    if (result.status === 'failed') throw new Error(result.message)
    if (result.status === 'done') session.tell(`Library saved to ${result.path}`)
  }

  return (
    <details open>
      <summary>My library</summary>
      {isEmpty && <p className="hint">Select something on the canvas and save it here to use again.</p>}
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
