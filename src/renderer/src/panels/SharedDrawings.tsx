import { useRef, useState, type DragEvent, type ReactNode } from 'react'
import type { DrawingInfo, FolderInfo } from '../../../shared/sharing'
import { refreshServer, useServer } from '../document/server'
import { usePreferences } from '../editor/preferences'
import { FileRow } from './files/FileRow'
import { ColumnHeadings } from './files/ColumnHeadings'
import { changedInside, foldersAround, foldersInOwnOrder, inOwnOrder, markingInside, ownerOf, sortableDrawing, sortBy, type FileItem, type Order, type Shared } from './files/items'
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
  dragged: Shared | null
  onDrag: (dragged: Shared | null) => void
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
export function DeletedDrawings({ shared: { drawings, run, isLoaded } }: { shared: SharedFiles }) {
  const deleted = drawings.filter(({ deletedAt }) => deletedAt)
  return (
    <section aria-label="Deleted drawings">
      <p>{isLoaded && deleted.length === 0 ? 'Nothing here. Drawings you delete can be brought back for 30 days.' : 'These can be brought back for 30 days.'}</p>
      <ul>
        {deleted.map(({ id, name }) => (
          <li key={id} className="deleted">
            <b>{name}</b>
            <button type="button" aria-label={`Restore ${name}`} onClick={() => void run(() => window.duranva.server.restoreDrawing(id))}>
              Restore
            </button>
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
  const dragOf = (from: Shared, sideOf?: (part: number) => Side | null, drop?: (side: Side) => void, onHold?: () => void) => {
    const { id } = from.info
    const at = (event: DragEvent) => {
      if (!dragged || dragged.info.id === id) return null
      const { top, height } = event.currentTarget.getBoundingClientRect()
      return sideOf?.((event.clientY - top) / height) ?? null
    }
    return {
      draggable: true,
      className: over?.id === id && dragged ? `drop-${over.side}` : dragged?.info.id === id ? 'dragged' : '',
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', from.info.name)
        onDrag(from)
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
        onDrag(null)
      }
    }
  }

  const rows = (some: readonly DrawingInfo[], folder: string | null) => {
    const sorted = order ? sortBy(some, order, sortableDrawing, classifications) : inOwnOrder(some)
    // Also those that aren't shown, so that they keep their places.
    const all = sorted.map(({ id }) => id)
    return (
      <ul>
        {sorted.filter((drawing) => folder !== null || isShown(drawing)).map((drawing) => {
          const from: Shared = { kind: 'drawing', info: drawing }
          const beside = (side: Side) => side !== 'inside' && onDrop({ folder, beside: { id: drawing.id, side, all } })
          return (
            <li key={drawing.id}>
              <DrawingRow drawing={drawing} item={itemOf(from)} drag={dragOf(from, (part) => (dragged?.kind !== 'drawing' ? null : part < 0.5 ? 'above' : 'below'), beside)} />
            </li>
          )
        })}
      </ul>
    )
  }

  /** The folders in a folder, or those that aren't in any that this person can see. */
  const foldersIn = (parent: string | null): ReactNode => {
    const siblings = folders.filter((folder) => (folder.parent && known.has(folder.parent) ? folder.parent : null) === parent)
    const sortable = (folder: FolderInfo) => ({ name: folder.name, owner: ownerOf(folder), marking: markingInside(folder.id, folders, present, classifications), changed: changedInside(folder.id, folders, present) })
    const sorted = order ? sortBy(siblings, order, sortable, classifications) : foldersInOwnOrder(siblings)
    const all = sorted.map(({ id }) => id)
    return sorted.filter((folder) => parent !== null || isShown(folder)).map((folder) => {
      const { id, name } = folder
      const inside = present.filter((drawing) => drawing.folder === id)
      const within = folders.filter((each) => each.parent === id)
      const isOpen = groups.isOpen(id, !isLong)
      const from: Shared = { kind: 'folder', info: folder }
      const isInDragged = dragged?.kind === 'folder' && foldersAround(folders, id).some((each) => each.id === dragged.info.id)
      const sideOf = (part: number): Side | null => (isInDragged ? null : dragged?.kind === 'folder' && part < 0.25 ? 'above' : dragged?.kind === 'folder' && part > 0.75 ? 'below' : 'inside')
      const drop = (side: Side) => onDrop(side === 'inside' ? { folder: id } : { folder: parent, beside: { id, side, all } })
      const count = [inside.length > 0 && `${inside.length}`, within.length > 0 && (within.length === 1 ? '1 folder' : `${within.length} folders`)].filter(Boolean).join(' + ') || '0'
      return (
        <section key={id} className="shared-folder" aria-label={`Folder ${name}`}>
          <FileRow
            item={itemOf(from)}
            icon="folder"
            owner={ownerOf(folder)}
            marking={markingInside(id, folders, present, classifications)}
            changed={changedInside(id, folders, present)}
            note={count}
            start={<Toggle name={name} isOpen={isOpen} onToggle={() => groups.toggle(id, !isLong)} />}
            drag={dragOf(from, sideOf, drop, () => !isOpen && groups.toggle(id, !isLong))}
          />
          {isOpen && (
            <div className="inside">
              {foldersIn(id)}
              {inside.length > 0 ? rows(inside, id) : within.length === 0 && <p>Nothing in this folder yet.</p>}
            </div>
          )}
        </section>
      )
    })
  }

  const isEmpty = !loose.some(isShown) && !folders.some(isShown)
  return (
    <>
      {shared.isLoaded && isEmpty && <p>{isFromOthers ? 'What others share with you will appear here.' : 'Drawings you share, or that others share with you, will appear here.'}</p>}
      {!isEmpty && (
        <>
          <ColumnHeadings order={order} onOrder={onOrder} />
          {foldersIn(null)}
          {rows(loose, null)}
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
