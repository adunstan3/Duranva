import { useEffect, useState } from 'react'
import type { DraftInfo, FileInfo } from '../../../shared/api'
import { markInName } from '../../../shared/fileNames'
import type { SharedKind } from '../../../shared/sharing'
import { useServer } from '../document/server'
import { useSession } from '../document/useSession'
import { removeOwnItem, useOwnItems } from '../library/ownItems'
import { MenuAt, type MenuPosition } from './ContextMenu'
import { Demo } from './Demo'
import { Dialog } from './Dialog'
import { FileRow } from './files/FileRow'
import { allActions, FilesBar } from './files/FilesBar'
import { FilesContext, keyOfDrawing, keyOfFolder, orders, pathOf, placedBeside, type FileItem, type Order, type Shared } from './files/items'
import { MoveDialog } from './files/MoveDialog'
import { useShared } from './files/useShared'
import { ImportButton } from './ImportButton'
import { Members } from './Members'
import { DrawingRow, fewDrawings, SharedDrawings, useGroups, type Drop } from './SharedDrawings'
import { Thumbnail } from './Thumbnail'

const orderKey = 'duranva.fileOrder'
const readOrder = (): Order => {
  const saved = localStorage.getItem(orderKey) ?? ''
  return saved in orders ? (saved as Order) : 'mine'
}

type Open =
  | { readonly kind: 'people'; readonly of: SharedKind; readonly id: string }
  | { readonly kind: 'move'; readonly item: Shared }
  /** Inside a folder, or at the top. */
  | { readonly kind: 'new folder'; readonly parent: string | null }

export function HomeScreen() {
  const { session } = useSession()
  const [files, setFiles] = useState<{ recent: FileInfo[]; drafts: DraftInfo[] } | null>(null)
  const refresh = () => void window.duranva.listFiles().then(setFiles)
  useEffect(refresh, [])
  const { isWebsite, server: api } = window.duranva
  // A website keeps drawings on the server, so there's nothing to do before signing in.
  const server = useServer()
  const isSignedIn = server.status === 'signed-in'
  const canStart = !isWebsite || isSignedIn
  const templates = useOwnItems().filter((item) => item.isTemplate)

  const shared = useShared()
  const { drawings, folders, run } = shared
  const groups = useGroups()
  const [selected, select] = useState<string | null>(null)
  const [renaming, startRenaming] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ item: FileItem; position: MenuPosition } | null>(null)
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState(readOrder)
  const [dragged, setDragged] = useState<Shared | null>(null)
  const [open, setOpen] = useState<Open | null>(null)
  const chooseOrder = (next: Order) => {
    setOrder(next)
    localStorage.setItem(orderKey, next)
  }

  const move = async (item: Shared, { folder, beside }: Drop) => {
    const { id, name, role } = item.info
    const now = item.kind === 'drawing' ? item.info.folder : item.info.parent
    const isElsewhere = folder !== now && (folder !== null || folders.some((each) => each.id === now))
    if (isElsewhere && role !== 'owner') return session.tell(`Only an owner of “${name}” can move it to another place.`)
    const isDone = await run(
      ...(isElsewhere ? [() => (item.kind === 'drawing' ? api.moveDrawing(id, folder) : api.moveFolder(id, folder))] : []),
      ...(beside ? [() => api.arrange(placedBeside(beside.all, id, beside.id, beside.side))] : [])
    )
    if (!isDone) return
    // Otherwise it would jump back to where it was.
    if (beside) chooseOrder('mine')
    if (isElsewhere) session.tell(folder ? `“${name}” is now in “${folders.find((each) => each.id === folder)?.name}”. The people of that folder can open it.` : `“${name}” is no longer in a folder.`)
  }

  const present = drawings.filter(({ deletedAt }) => !deletedAt)
  const isLong = present.length > fewDrawings
  const itemOf = (item: Shared): FileItem => {
    const { id, name, role } = item.info
    const [canEdit, isOwner] = [role !== 'viewer', role === 'owner']
    const people = { label: 'People', title: 'See who can use it', run: () => setOpen({ kind: 'people', of: item.kind, id }) }
    const moving = isOwner ? [{ label: 'Move', title: 'Put it in a folder, or take it out', run: () => setOpen({ kind: 'move', item }) }] : []
    if (item.kind === 'drawing') {
      return {
        key: keyOfDrawing(id),
        name,
        open: () => void session.openShared(id),
        rename: canEdit ? (next) => void run(() => api.renameDrawing(id, next)) : undefined,
        actions: [people, ...moving, ...(isOwner ? [{ label: 'Delete', title: 'It can be brought back for 30 days.', run: () => void run(() => api.removeDrawing(id)) }] : [])]
      }
    }
    return {
      key: keyOfFolder(id),
      name,
      open: () => groups.toggle(id, !isLong),
      rename: isOwner ? (next) => void run(() => api.renameFolder(id, next)) : undefined,
      actions: [
        ...(canEdit ? [{ label: 'New folder inside', run: () => setOpen({ kind: 'new folder', parent: id }) }] : []),
        people,
        ...moving,
        ...(isOwner ? [{ label: 'Delete', title: 'Only an empty folder can be deleted.', run: () => void run(() => api.removeFolder(id)) }] : [])
      ]
    }
  }
  const itemOfFile = ({ path, name }: FileInfo): FileItem => ({
    key: `file ${path}`,
    name,
    open: () => void session.open(path),
    actions: [{ label: 'Remove from list', title: 'Take this off the list. The file stays where it is.', run: () => void window.duranva.forgetRecent(path).then(refresh) }]
  })
  const itemOfDraft = ({ id }: DraftInfo): FileItem => ({
    key: `draft ${id}`,
    name: 'Untitled',
    open: () => void session.openDraft(id),
    actions: [{ label: 'Delete', title: isWebsite ? 'Delete this draft for good' : 'Move this draft to the Recycle Bin', run: () => void window.duranva.removeDraft(id, true).then(refresh) }]
  })

  const items = [
    ...present.map((info) => itemOf({ kind: 'drawing', info })),
    ...folders.map((info) => itemOf({ kind: 'folder', info })),
    ...(files?.recent.map(itemOfFile) ?? []),
    ...(files?.drafts.map(itemOfDraft) ?? [])
  ]
  const recentRow = (file: FileInfo) => (
    <li key={file.path}>
      <FileRow item={itemOfFile(file)} title={file.path} marking={markInName(file.name)} place={file.path.replace(/[\\/][^\\/]*$/, '')} changed={file.modified} />
    </li>
  )

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const isFound = (text: string) => words.every((word) => text.toLowerCase().includes(word))
  const foundShared = present.filter((drawing) => isFound(`${drawing.name} ${pathOf(folders, drawing.folder)} ${drawing.changedBy}`))
  const foundFiles = files?.recent.filter(({ name }) => isFound(name)) ?? []
  const count = foundShared.length + foundFiles.length

  const managed = open?.kind === 'people' ? (open.of === 'folder' ? folders : drawings).find(({ id }) => id === open.id) : undefined
  const around = open?.kind === 'people' && open.of === 'folder' ? folders.find(({ id }) => id === folders.find((each) => each.id === open.id)?.parent) : undefined
  const close = () => setOpen(null)
  const from = dragged && (dragged.kind === 'drawing' ? dragged.info.folder : dragged.info.parent)
  const canComeOut = !!from && dragged?.info.role === 'owner' && folders.some(({ id }) => id === from)

  return (
    <FilesContext value={{ selected, renaming, select, startRenaming, openMenu: (item, position) => setMenu({ item, position }) }}>
      <main
        className="home"
        aria-label="Home"
        onClick={(event) => !(event.target as Element).closest('.file-row, .files-bar, dialog, .context-menu') && select(null)}
        onKeyDown={(event) => event.key === 'Escape' && select(null)}
      >
        {canStart && (
          <FilesBar
            search={search}
            onSearch={setSearch}
            selected={items.find(({ key }) => key === selected) ?? null}
            order={order}
            onOrder={chooseOrder}
            onNewFolder={isSignedIn ? () => setOpen({ kind: 'new folder', parent: null }) : undefined}
            onTakeOut={
              canComeOut
                ? () => {
                    setDragged(null)
                    void move(dragged!, { folder: null })
                  }
                : undefined
            }
          >
            <button type="button" className="primary" onClick={() => void session.createNew()}>
              New drawing
            </button>
            <button type="button" onClick={() => void session.open()}>
              Open a file
            </button>
            <ImportButton />
          </FilesBar>
        )}

        <div className="home-files">
          {canStart && words.length > 0 && (
            <section aria-label="Found files">
              <p role="status">{count === 0 ? 'Nothing found. Try fewer words.' : `${count} found`}</p>
              <ul>
                {foundShared.map((drawing) => (
                  <li key={drawing.id}>
                    <DrawingRow drawing={drawing} item={itemOf({ kind: 'drawing', info: drawing })} place={pathOf(folders, drawing.folder)} />
                  </li>
                ))}
                {foundFiles.map(recentRow)}
              </ul>
            </section>
          )}

          {canStart && words.length === 0 && templates.length > 0 && (
            <section aria-label="Templates">
              <h2>Start from a template</h2>
              <div className="templates">
                {templates.map(({ id, name, scene }) => (
                  <div key={id} className="own-tile">
                    <button type="button" className="tile" title={name} onClick={() => void session.createNew(scene)}>
                      <Thumbnail scene={scene} />
                      <span>{name}</span>
                    </button>
                    <button type="button" className="remove" aria-label={`Remove template ${name}`} title="Remove this template. Drawings made from it stay." onClick={() => removeOwnItem(id).catch(session.report)}>
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {words.length === 0 && files && files.drafts.length > 0 && (
            <section aria-label="Drafts">
              <h2>Drafts</h2>
              <p>{isWebsite ? "Only in this browser, because it couldn't be sent to the server yet. Open it, then choose Share." : 'Kept safe on this computer, but not saved to a file yet.'}</p>
              <ul>
                {files.drafts.map((draft) => (
                  <li key={draft.id}>
                    <FileRow item={itemOfDraft(draft)} changed={draft.modified} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(words.length === 0 || !isSignedIn) && (
            <SharedDrawings
              shared={shared}
              order={order}
              itemOf={itemOf}
              dragged={dragged}
              onDrag={setDragged}
              onDrop={(drop) => {
                setDragged(null)
                if (dragged) void move(dragged, drop)
              }}
              groups={groups}
            />
          )}

          {words.length === 0 && !isWebsite && (
            <section aria-label="Recent files">
              <h2>Recent files</h2>
              {files?.recent.length === 0 && <p>Drawings you save or open will appear here.</p>}
              <ul>{files?.recent.map(recentRow)}</ul>
            </section>
          )}

          {words.length === 0 && <Demo />}
        </div>
      </main>

      {menu && (
        <MenuAt position={menu.position} height={allActions(menu.item, startRenaming).length * 32 + 12} onClose={() => setMenu(null)}>
          {allActions(menu.item, startRenaming).map(({ label, title, run }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              title={title}
              onClick={() => {
                setMenu(null)
                run()
              }}
            >
              {label}
            </button>
          ))}
        </MenuAt>
      )}
      {open?.kind === 'move' && (
        <MoveDialog
          item={open.item}
          folders={folders}
          onClose={close}
          onMove={(folder) => {
            close()
            void move(open.item, { folder })
          }}
        />
      )}
      {open?.kind === 'new folder' && (
        <NewFolder
          inside={folders.find(({ id }) => id === open.parent)?.name}
          onClose={close}
          onCreate={(name) => {
            close()
            if (open.parent && !groups.isOpen(open.parent, !isLong)) groups.toggle(open.parent, !isLong)
            void run(() => api.createFolder(name, open.parent))
          }}
        />
      )}
      {open?.kind === 'people' && managed && (
        <Dialog
          title={`People in “${managed.name}”`}
          onClose={() => {
            close()
            void shared.refresh()
          }}
        >
          {open.of === 'folder' && <p>They can use everything in this folder.{around && ` So can the people in “${around.name}”, which it's in.`}</p>}
          <Members kind={open.of} id={open.id} isOwner={managed.role === 'owner'} onLeave={close} />
        </Dialog>
      )}
    </FilesContext>
  )
}

function NewFolder({ inside, onCreate, onClose }: { inside?: string; onCreate: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  return (
    <Dialog
      title={inside ? `New folder in “${inside}”` : 'New folder'}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="new-folder" className="primary" disabled={!name.trim()}>
            Create
          </button>
        </>
      }
    >
      <form
        id="new-folder"
        className="new-folder"
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim()) onCreate(name.trim())
        }}
      >
        <input type="text" aria-label="Folder name" placeholder="Name" autoFocus maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
      </form>
    </Dialog>
  )
}
