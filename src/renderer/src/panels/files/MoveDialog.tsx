import type { FolderInfo } from '../../../../shared/sharing'
import { Dialog } from '../Dialog'
import { foldersAround, pathOf, type Shared } from './items'

/** The same as dragging, for whoever would rather not, or for a folder that's far away. */
export function MoveDialog({ item, folders, onMove, onClose }: { item: Shared; folders: readonly FolderInfo[]; onMove: (folder: string | null) => void; onClose: () => void }) {
  const now = item.kind === 'drawing' ? item.info.folder : item.info.parent
  const places = folders
    .filter(({ id, role }) => id !== now && role !== 'viewer' && !(item.kind === 'folder' && foldersAround(folders, id).some((each) => each.id === item.info.id)))
    .map(({ id }) => ({ id, path: pathOf(folders, id) }))
    .toSorted((a, b) => a.path.localeCompare(b.path))
  return (
    <Dialog title={`Move “${item.info.name}”`} onClose={onClose}>
      <p>The people of the folder you choose can open it too.</p>
      <ul className="move-list">
        {now && (
          <li>
            <button type="button" onClick={() => onMove(null)}>
              Out of its folder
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
      {places.length === 0 && !now && <p>There is no folder yet that you can move it to.</p>}
    </Dialog>
  )
}
