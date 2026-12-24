import { useRef, useState, type DragEvent, type ReactNode } from 'react'
import type { DrawingInfo, FolderInfo } from '../../../shared/sharing'
import { refreshServer, useServer } from '../document/server'
import { usePreferences } from '../editor/preferences'
import { FileRow } from './files/FileRow'
import { ColumnHeadings } from './files/ColumnHeadings'
import { changedInside, foldersAround, foldersInOwnOrder, inOwnOrder, markingInside, ownerOf, sortableDrawing, sortBy, type FileItem, type Order, type Shared, type Sortable } from './files/items'
import type { SharedFiles } from './files/useShared'
import { Mentions } from './Mentions'
import { SignIn } from './SignIn'

/** With more drawings than this, folders start closed. */
export const fewDrawings = 15
/** How long to hold something over a closed folder before it opens. */
const openingTime = 700

type Side = 'inside' | 'above' | 'below'
export interface Drop {
  readonly folder: string | null
  /** To give it a place among these, instead of only moving it. */
  readonly beside?: { readonly id: string; readonly side: 'above' | 'below'; readonly all: readonly string[] }
}

interface Props {
  shared: SharedFiles
  order: Order | null
  onOrder: (order: Order | null) => void
  /** Only what belongs to others. */
  isFromOthers: boolean
  itemOf: (shared: Shared) => FileItem
  /** Empty if nothing is. */
  dragged: readonly Shared[]
  onDrag: (dragged: readonly Shared[]) => void
  onDrop: (drop: Drop) => void
  /** Which folders were opened or closed by hand. */
  groups: Groups
}

/** The drawings and folders on the server, or the way to sign in. Not there if the app has no server. */
export function SharedDrawings(props: Props) {
  const server = useServer()
  if (server.status === 'none') return null
  return (
    <section aria-label="Shared drawings">
      {server.status === 'signed-in' ? (
        <Lists {...props} />
      ) : (
        <>
          <h2>Shared drawings</h2>
          <SignIn />
        </>
      )}
    </section>
  )
}

/** Who is signed in, and what's new for them. */
export function SignedIn() {
  const server = useServer()
  if (server.status !== 'signed-in') return null
  return (
    <div className="signed-in">
      <Mentions key={server.person.id} />
      <span>{server.person.name}</span>
      <button type="button" onClick={() => void window.duranva.server.signOut().then(refreshServer)}>
        Sign out
      </button>
    </div>
  )
}

/** What was deleted in the last 30 days. */
export function DeletedDrawings({ shared, order, onOrder, itemOf }: Pick<Props, 'shared' | 'order' | 'onOrder'> & { itemOf: (drawing: DrawingInfo) => FileItem }) {
  const { classifications } = usePreferences()
  const deleted = shared.drawings.filter(({ deletedAt }) => deletedAt)
  if (deleted.length === 0) return shared.isLoaded && <p>Nothing here. Drawings you delete can be brought back for 30 days.</p>
  return (
    <section aria-label="Deleted drawings">
      <p>These can be brought back for 30 days. Select one to restore it.</p>
      <ColumnHeadings order={order} onOrder={onOrder} />
      <ul>
        {(order ? sortBy(deleted, order, sortableDrawing, classifications) : deleted).map((drawing) => (
          <li key={drawing.id}>
            <DrawingRow drawing={drawing} item={itemOf(drawing)} />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function DrawingRow({ drawing, item, place, drag }: { drawing: DrawingInfo; item: FileItem; place?: string; drag?: Parameters<typeof FileRow>[0]['drag'] }) {
  return <FileRow item={item} owner={ownerOf(drawing)} marking={drawing.marking} person={drawing.changedBy} changed={drawing.changedAt} place={place} note={drawing.role === 'viewer' ? 'View only' : undefined} drag={drag} />
}

function Lists({ shared, order, onOrder, isFromOthers, itemOf, dragged, onDrag, onDrop, groups }: Props) {
  const { drawings, folders } = shared
  const { classifications } = usePreferences()
  const [over, setOver] = useState<{ id: string; side: Side } | null>(null)
  const hovering = useRef<{ id: string; since: number } | null>(null)

  const present = drawings.filter(({ deletedAt }) => !deletedAt)
  const known = new Set(folders.map(({ id }) => id))
  // Someone can have access to a drawing without being in its folder.
  const loose = present.filter(({ folder }) => !folder || !known.has(folder))
  const isShown = ({ role }: { role: string }) => !isFromOthers || role !== 'owner'
  const isLong = present.length > fewDrawings

  /** What moves a row, and shows what would happen when something is dropped on it. `sideOf` says where that would go, if anywhere. */
  const isDragged = (id: string) => dragged.some(({ info }) => info.id === id)
  const areAll = (kind: Shared['kind']) => dragged.length > 0 && dragged.every((each) => each.kind === kind)
  const dragOf = (from: Shared, sideOf?: (part: number) => Side | null, drop?: (side: Side) => void, onHold?: () => void) => {
    const { id } = from.info
    const at = (event: DragEvent) => {
      if (dragged.length === 0 || isDragged(id)) return null
      const { top, height } = event.currentTarget.getBoundingClientRect()
      return sideOf?.((event.clientY - top) / height) ?? null
    }
    return {
      draggable: true,
      className: over?.id === id && dragged.length > 0 ? `drop-${over.side}` : isDragged(id) ? 'dragged' : '',
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', from.info.name)
        onDrag([from])
      },
      onDragOver: (event: DragEvent) => {
        const side = at(event)
        if (!side) return setOver(null)
        event.preventDefault()
        if (over?.id !== id || over.side !== side) setOver({ id, side })
        if (hovering.current?.id !== id) hovering.current = { id, since: Date.now() }
        else if (side === 'inside' && Date.now() - hovering.current.since > openingTime) onHold?.()
      },
      onDragLeave: () => {
        setOver(null)
        hovering.current = null
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault()
        const side = at(event)
        setOver(null)
        if (side) drop?.(side)
      },
      onDragEnd: () => {
        setOver(null)
        onDrag([])
      }
    }
  }

  const rowOf = (info: DrawingInfo, folder: string | null, all: readonly string[]) => {
    const from: Shared = { kind: 'drawing', info }
    const beside = (side: Side) => side !== 'inside' && onDrop({ folder, beside: { id: info.id, side, all } })
    return (
      <li key={info.id}>
        <DrawingRow drawing={info} item={itemOf(from)} drag={dragOf(from, (part) => (!areAll('drawing') ? null : part < 0.5 ? 'above' : 'below'), beside)} />
      </li>
    )
  }

  const sectionOf = (info: FolderInfo, parent: string | null, all: readonly string[]) => {
    const { id, name } = info
    const isOpen = groups.isOpen(id, !isLong)
    const from: Shared = { kind: 'folder', info }
    const isInDragged = foldersAround(folders, id).some((each) => isDragged(each.id))
    const sideOf = (part: number): Side | null => (isInDragged ? null : areAll('folder') && part < 0.25 ? 'above' : areAll('folder') && part > 0.75 ? 'below' : 'inside')
    const drop = (side: Side) => onDrop(side === 'inside' ? { folder: id } : { folder: parent, beside: { id, side, all } })
    return (
      <section key={id} className="shared-folder" aria-label={`Folder ${name}`}>
        <FileRow
          item={itemOf(from)}
          icon="folder"
          owner={ownerOf(info)}
          marking={markingInside(id, folders, present, classifications)}
          changed={changedInside(id, folders, present)}
          start={<Toggle name={name} isOpen={isOpen} onToggle={() => groups.toggle(id, !isLong)} />}
          drag={dragOf(from, sideOf, drop, () => !isOpen && groups.toggle(id, !isLong))}
        />
        {isOpen && <div className="inside">{contentsOf(id) ?? <p>Nothing in this folder yet.</p>}</div>}
      </section>
    )
  }

  /** What's in a folder, or what isn't in any that this person can see. Folders come first, unless it's sorted by a column. */
  const contentsOf = (parent: string | null): ReactNode => {
    const within = folders.filter((folder) => (folder.parent && known.has(folder.parent) ? folder.parent : null) === parent)
    const inside = parent === null ? loose : present.filter(({ folder }) => folder === parent)
    const sortable = ({ kind, info }: Shared): Sortable =>
      kind === 'drawing'
        ? sortableDrawing(info)
        : { name: info.name, owner: ownerOf(info), marking: markingInside(info.id, folders, present, classifications), changed: changedInside(info.id, folders, present) }
    const all = [...foldersInOwnOrder(within).map((info): Shared => ({ kind: 'folder', info })), ...inOwnOrder(inside).map((info): Shared => ({ kind: 'drawing', info }))]
    const sorted = order ? sortBy(all, order, sortable, classifications) : all
    // Also those that aren't shown, so that they keep their places.
    const idsOf = (kind: Shared['kind']) => sorted.filter((each) => each.kind === kind).map(({ info }) => info.id)
    const [folderIds, drawingIds] = [idsOf('folder'), idsOf('drawing')]
    const shown = sorted.filter(({ info }) => parent !== null || isShown(info))
    if (shown.length === 0) return null
    // Drawings that follow each other are one list.
    const lists: ReactNode[] = []
    let list: ReactNode[] = []
    const endList = () => {
      if (list.length > 0) lists.push(<ul key={`list ${lists.length}`}>{list}</ul>)
      list = []
    }
    for (const { kind, info } of shown) {
      if (kind === 'drawing') list.push(rowOf(info, parent, drawingIds))
      else {
        endList()
        lists.push(sectionOf(info, parent, folderIds))
      }
    }
    endList()
    return lists
  }

  const isEmpty = !loose.some(isShown) && !folders.some(isShown)
  return (
    <>
      {shared.isLoaded && isEmpty && <p>{isFromOthers ? 'What others share with you will appear here.' : 'Drawings you share, or that others share with you, will appear here.'}</p>}
      {!isEmpty && (
        <>
          <ColumnHeadings order={order} onOrder={onOrder} />
          {contentsOf(null)}
        </>
      )}
    </>
  )
}

const Toggle = ({ name, isOpen, onToggle }: { name: string; isOpen: boolean; onToggle: () => void }) => (
  <button type="button" className="toggle" aria-expanded={isOpen} aria-label={`${isOpen ? 'Close' : 'Open'} ${name}`} onClick={onToggle}>
    <span aria-hidden>{isOpen ? '▾' : '▸'}</span>
  </button>
)

const openGroupsKey = 'duranva.sharedGroups'

function readGroups(): Record<string, boolean> {
  try {
    return (JSON.parse(localStorage.getItem(openGroupsKey) ?? '{}') as Record<string, boolean> | null) ?? {}
  } catch {
    return {}
  }
}

/** What was opened or closed by hand, so that it's the same the next time. */
export function useGroups() {
  const [chosen, setChosen] = useState(readGroups)
  const isOpen = (id: string, startsOpen: boolean) => chosen[id] ?? startsOpen
  const toggle = (id: string, startsOpen: boolean) => {
    const next = { ...chosen, [id]: !isOpen(id, startsOpen) }
    setChosen(next)
    localStorage.setItem(openGroupsKey, JSON.stringify(next))
  }
  return { isOpen, toggle }
}
export type Groups = ReturnType<typeof useGroups>
