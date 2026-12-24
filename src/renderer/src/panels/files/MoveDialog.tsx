import type { FolderInfo } from '../../../../shared/sharing'
import { Dialog } from '../Dialog'
import { foldersAround, pathOf, type Shared } from './items'

/** The same as dragging, for whoever would rather not, or for a folder that's far away. */
export function MoveDialog({ items, folders, onMove, onClose }: { items: readonly Shared[]; folders: readonly FolderInfo[]; onMove: (folder: string | null) => void; onClose: () => void }) {
  const around = new Set(items.map(({ kind, info }) => (kind === 'drawing' ? info.folder : info.parent)))
  const isInFolder = folders.some(({ id }) => around.has(id))
  // Not where all of them are already, and no folder into itself.
  const places = folders
    .filter(({ id, role }) => !(around.size === 1 && around.has(id)) && role !== 'viewer' && !foldersAround(folders, id).some((each) => items.some(({ info }) => info.id === each.id)))
    .map(({ id }) => ({ id, path: pathOf(folders, id) }))
    .toSorted((a, b) => a.path.localeCompare(b.path))
  return (
    <Dialog title={items.length === 1 ? `Move “${items[0]!.info.name}”` : `Move ${items.length} items`} onClose={onClose}>
      <p>The people of the folder you choose can open it too.</p>
      <ul className="move-list">
        {isInFolder && (
          <li>
            <button type="button" onClick={() => onMove(null)}>
              {items.length === 1 ? 'Out of its folder' : 'Out of their folders'}
            </button>
          </li>
        )}
        {places.map(({ id, path }) => (
          <li key={id}>
            <button type="button" onClick={() => onMove(id)}>
              {path}
            </button>
          </li>
        ))}
      </ul>
      {places.length === 0 && !isInFolder && <p>There is no folder yet that you can move it to.</p>}
    </Dialog>
  )
}
