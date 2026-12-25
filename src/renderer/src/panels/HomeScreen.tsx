import { useEffect, useRef, useState } from 'react'
import type { DraftInfo, FileInfo } from '../../../shared/api'
import { copyName, markInName } from '../../../shared/fileNames'
import type { Answer, DrawingInfo, SharedKind } from '../../../shared/sharing'
import { useServer } from '../document/server'
import { useSession } from '../document/useSession'
import { usePreferences } from '../editor/preferences'
import { removeOwnItem, useOwnItems } from '../library/ownItems'
import { MenuAt, type MenuPosition } from './ContextMenu'
import { Demo } from './Demo'
import { Dialog } from './Dialog'
import { ColumnHeadings } from './files/ColumnHeadings'
import { FileRow } from './files/FileRow'
import { actionsOf, FilesBar, type Tab } from './files/FilesBar'
import { FilesContext, highestText, innermostFirst, keyOfDrawing, keyOfFolder, outermost, pathOf, placedBeside, selectionAfter, sortableDrawing, sortBy, type FileItem, type Files, type Order, type Shared } from './files/items'
import { MoveDialog } from './files/MoveDialog'
import { ShareDialog } from './files/ShareDialog'
import { useShared } from './files/useShared'
import { ImportButton } from './ImportButton'
import { Members } from './Members'
import { DeletedDrawings, DrawingRow, fewDrawings, SharedDrawings, SignedIn, useGroups, type Drop } from './SharedDrawings'
import { Thumbnail } from './Thumbnail'
import { Tip } from './Tip'

const orderKey = 'duranva.sortedBy'
function readOrder(): Order | null {
  try {
    const saved = JSON.parse(localStorage.getItem(orderKey) ?? 'null') as Order | null
    return saved && ['name', 'owner', 'marking', 'changed'].includes(saved.column) ? { column: saved.column, isReversed: !!saved.isReversed } : null
  } catch {
    return null
  }
}
/** Where someone was before they opened a drawing. The app always starts at the first one. */
const last: { tab: Tab } = { tab: 'home' }

type Open =
  | { readonly kind: 'people'; readonly of: SharedKind; readonly id: string }
  | { readonly kind: 'move'; readonly items: readonly Shared[] }
  | { readonly kind: 'share'; readonly items: readonly Shared[] }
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
  const [chosen, setChosen] = useState<readonly string[]>([])
  /** Where a selection with Shift starts. */
  const anchor = useRef<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const select: Files['select'] = (key, keys = { ctrlKey: false, shiftKey: false }) => {
    const all = [...(list.current?.querySelectorAll<HTMLElement>('button.file') ?? [])].flatMap(({ dataset }) => dataset.key ?? [])
    setChosen(selectionAfter(all, selected.map((item) => item.key), anchor.current, key, keys))
    if (!keys.shiftKey || !anchor.current || !all.includes(anchor.current)) anchor.current = key
  }
  const clearSelection = () => {
    setChosen([])
    anchor.current = null
  }
  const clicked = useRef<string | null>(null)
  const [renaming, startRenaming] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ items: readonly FileItem[]; position: MenuPosition } | null>(null)
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState(readOrder)
  const [dragged, setDragged] = useState<readonly Shared[]>([])
  const [open, setOpen] = useState<Open | null>(null)
  const chooseOrder = (next: Order | null) => {
    setOrder(next)
    localStorage.setItem(orderKey, JSON.stringify(next))
  }
  const { classifications } = usePreferences()
  const [chosenTab, setTab] = useState(last.tab)
  const tabs: readonly Tab[] = server.status === 'none' ? ['local'] : ['home', ...(isSignedIn ? (['shared'] as const) : []), ...(isWebsite ? [] : (['local'] as const)), ...(isSignedIn ? (['deleted'] as const) : [])]
  const tab = tabs.includes(chosenTab) ? chosenTab : tabs[0]!
  const chooseTab = (next: Tab) => {
    last.tab = next
    setTab(next)
    setSearch('')
    clearSelection()
  }

  const placeOf = ({ kind, info }: Shared) => (kind === 'drawing' ? info.folder : info.parent)
  const move = async (some: readonly Shared[], { folder, beside }: Drop) => {
    const moved = outermost(some, folders)
    const elsewhere = moved.filter((item) => folder !== placeOf(item) && (folder !== null || folders.some(({ id }) => id === placeOf(item))))
    const locked = elsewhere.find(({ info }) => info.role !== 'owner')
    if (locked) return session.tell(`Only an owner of “${locked.info.name}” can move it to another place.`)
    const isDone = await run(
      ...elsewhere.map(({ kind, info }) => () => (kind === 'drawing' ? api.moveDrawing(info.id, folder) : api.moveFolder(info.id, folder))),
      ...(beside ? [() => api.arrange(placedBeside(beside.all, moved.map(({ info }) => info.id), beside.id, beside.side))] : [])
    )
    if (!isDone) return
    // Otherwise it would jump back to where it was.
    if (beside) chooseOrder(null)
    const [first] = elsewhere
    if (!first) return
    const [what, are, their] = elsewhere.length === 1 ? [`“${first.info.name}”`, 'is', 'a folder'] : [`${elsewhere.length} items`, 'are', 'folders']
    session.tell(folder ? `${what} ${are} now in “${folders.find((each) => each.id === folder)?.name}”. The people of that folder can open ${elsewhere.length === 1 ? 'it' : 'them'}.` : `${what} ${are} no longer in ${their}.`)
  }

  const present = drawings.filter(({ deletedAt }) => !deletedAt)
  const isLong = present.length > fewDrawings
  const sharedOf = (some: readonly FileItem[]) => some.flatMap((item) => item.shared ?? [])
  const drawingsOf = (some: readonly FileItem[]) => sharedOf(some).flatMap((item) => (item.kind === 'drawing' ? [item.info] : []))

  /** A copy of one's own, in the same folder if that's possible. */
  const duplicate = (some: readonly DrawingInfo[]) => {
    const names = new Set(present.map(({ name }) => name))
    return run(
      ...some.map(({ id, name, folder }) => async () => {
        const file = await api.downloadDrawing(id)
        if (!file.ok) return file
        let number = 1
        while (names.has(copyName(name, number))) number++
        const free = copyName(name, number)
        names.add(free)
        const canAdd = folders.some((each) => each.id === folder && each.role !== 'viewer')
        return api.createDrawing(free, file.value, canAdd ? folder : null)
      })
    )
  }
  const duplicateFiles = async (paths: readonly string[]) => {
    for (const path of paths) {
      const result = await window.duranva.duplicateFile(path)
      if (result.status === 'failed') session.report(new Error(result.message))
    }
    refresh()
  }
  // What can be done to several at once. Things go together if they have the same one of these.
  const bulk = {
    share: (some: readonly FileItem[]) => setOpen({ kind: 'share', items: sharedOf(some) }),
    download: (some: readonly FileItem[]) => void session.downloadAll(drawingsOf(some), highestText(drawingsOf(some).map(({ marking }) => marking), classifications)),
    duplicate: (some: readonly FileItem[]) => void duplicate(drawingsOf(some)),
    move: (some: readonly FileItem[]) => setOpen({ kind: 'move', items: outermost(sharedOf(some), folders) }),
    remove: (some: readonly FileItem[]) => void run(...innermostFirst(sharedOf(some), folders).map(({ kind, info }) => () => (kind === 'drawing' ? api.removeDrawing(info.id) : api.removeFolder(info.id)))),
    restore: (some: readonly FileItem[]) => void run(...drawingsOf(some).map(({ id }) => () => api.restoreDrawing(id))),
    duplicateFiles: (some: readonly FileItem[]) => void duplicateFiles(some.flatMap(({ path }) => path ?? [])),
    forget: async (some: readonly FileItem[]) => {
      for (const { path } of some) if (path) await window.duranva.forgetRecent(path)
      refresh()
    },
    removeDrafts: async (some: readonly FileItem[]) => {
      for (const { draft } of some) if (draft) await window.duranva.removeDraft(draft, true)
      refresh()
    }
  }

  const itemOf = (item: Shared): FileItem => {
    const { id, name, role } = item.info
    const [canEdit, isOwner] = [role !== 'viewer', role === 'owner']
    const openPeople = () => setOpen({ kind: 'people', of: item.kind, id })
    const people = isOwner ? { label: 'Share', title: 'Add people, or change what they can do', run: openPeople, runAll: bulk.share } : { label: 'People', title: 'See who can use it', run: openPeople }
    const moving = isOwner ? [{ label: 'Move', title: 'Put it in a folder, or take it out', run: () => setOpen({ kind: 'move', items: [item] }), runAll: bulk.move }] : []
    const removing = (title: string, remove: () => Promise<Answer<null>>) => (isOwner ? [{ label: 'Delete', title, run: () => void run(remove), runAll: bulk.remove }] : [])
    if (item.kind === 'drawing') {
      return {
        key: keyOfDrawing(id),
        name,
        shared: item,
        open: () => void session.openShared(id),
        rename: canEdit ? (next) => void run(() => api.renameDrawing(id, next)) : undefined,
        actions: [
          people,
          { label: 'Download', title: 'Save a copy as a file', run: () => void session.download(item.info).then(refresh), runAll: bulk.download },
          { label: 'Duplicate', title: 'Make a copy of your own on the server', run: () => void duplicate([item.info]), runAll: bulk.duplicate },
          ...moving,
          ...removing('It can be brought back for 30 days.', () => api.removeDrawing(id))
        ]
      }
    }
    return {
      key: keyOfFolder(id),
      name,
      shared: item,
      open: () => groups.toggle(id, !isLong),
      rename: isOwner ? (next) => void run(() => api.renameFolder(id, next)) : undefined,
      actions: [
        ...(canEdit ? [{ label: 'New folder inside', run: () => setOpen({ kind: 'new folder', parent: id }) }] : []),
        people,
        ...moving,
        ...removing('Only an empty folder can be deleted.', () => api.removeFolder(id))
      ]
    }
  }
  const itemOfDeleted = (info: DrawingInfo): FileItem => ({
    key: keyOfDrawing(info.id),
    name: info.name,
    shared: { kind: 'drawing', info },
    actions: [{ label: 'Restore', title: 'Put it back where it was', run: () => void run(() => api.restoreDrawing(info.id)), runAll: bulk.restore }]
  })
  const itemOfFile = ({ path, name }: FileInfo): FileItem => ({
    key: `file ${path}`,
    name,
    path,
    open: () => void session.open(path),
    actions: [
      { label: 'Duplicate', title: 'Make a copy next to it', run: () => void duplicateFiles([path]), runAll: bulk.duplicateFiles },
      { label: 'Remove from list', title: 'Take this off the list. The file stays where it is.', run: () => void window.duranva.forgetRecent(path).then(refresh), runAll: bulk.forget }
    ]
  })
  const itemOfDraft = ({ id }: DraftInfo): FileItem => ({
    key: `draft ${id}`,
    name: 'Untitled',
    draft: id,
    open: () => void session.openDraft(id),
    // Not several at once where they would be gone for good.
    actions: [{ label: 'Delete', title: isWebsite ? 'Delete this draft for good' : 'Move this draft to the Recycle Bin', run: () => void window.duranva.removeDraft(id, true).then(refresh), runAll: isWebsite ? undefined : bulk.removeDrafts }]
  })

  const items = [
    ...present.map((info) => itemOf({ kind: 'drawing', info })),
    ...folders.map((info) => itemOf({ kind: 'folder', info })),
    ...drawings.filter(({ deletedAt }) => deletedAt).map(itemOfDeleted),
    ...(files?.recent.map(itemOfFile) ?? []),
    ...(files?.drafts.map(itemOfDraft) ?? [])
  ]
  const sortableFile = ({ name, modified }: FileInfo) => ({ name, owner: null, marking: markInName(name), changed: modified })
  const sortFiles = (some: readonly FileInfo[]) => (order ? sortBy(some, order, sortableFile, classifications) : some)
  const selected = chosen.flatMap((key) => items.find((item) => item.key === key) ?? [])
  const recentRow = (file: FileInfo, owner?: string) => (
    <li key={file.path}>
      <FileRow item={itemOfFile(file)} title={file.path} owner={owner} marking={markInName(file.name)} place={file.path.replace(/[\\/][^\\/]*$/, '')} changed={file.modified} />
    </li>
  )

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const isFound = (text: string) => words.every((word) => text.toLowerCase().includes(word))
  const foundShared = present.filter((drawing) => isFound(`${drawing.name} ${pathOf(folders, drawing.folder)} ${drawing.changedBy}`))
  const foundFiles = files?.recent.filter(({ name }) => isFound(name)) ?? []
  const found = [...foundShared.map((drawing) => ({ drawing, file: null, by: sortableDrawing(drawing) })), ...foundFiles.map((file) => ({ drawing: null, file, by: sortableFile(file) }))]
  const count = foundShared.length + foundFiles.length

  const managed = open?.kind === 'people' ? (open.of === 'folder' ? folders : drawings).find(({ id }) => id === open.id) : undefined
  const around = open?.kind === 'people' && open.of === 'folder' ? folders.find(({ id }) => id === folders.find((each) => each.id === open.id)?.parent) : undefined
  const close = () => setOpen(null)
  const canComeOut = dragged.some((item) => folders.some(({ id }) => id === placeOf(item))) && dragged.every(({ info }) => info.role === 'owner')

  return (
    <FilesContext value={{ selected: chosen, renaming, select, startRenaming, openMenu: (item, position) => setMenu({ items: chosen.includes(item.key) ? selected : [item], position }) }}>
      <main
        className="home"
        aria-label="Home"
        onClickCapture={(event) => {
          if (event.detail < 2) clicked.current = (event.target as Element).closest<HTMLElement>('button.file')?.dataset.key ?? null
          // The bar just grew, so the second click of a double click can be on something else.
          else if (clicked.current) event.stopPropagation()
        }}
        onDoubleClickCapture={() => items.find(({ key }) => key === clicked.current)?.open?.()}
        onClick={(event) => !(event.target as Element).closest('.file-row, .files-bar, dialog, .context-menu') && clearSelection()}
        onKeyDown={(event) => event.key === 'Escape' && clearSelection()}
      >
        {canStart && (
          <FilesBar
            search={search}
            onSearch={setSearch}
            selected={selected}
            person={<SignedIn />}
            shown={tabs}
            tab={tab}
            onTab={chooseTab}
            onTakeOut={
              canComeOut
                ? () => {
                    setDragged([])
                    void move(dragged, { folder: null })
                  }
                : undefined
            }
          >
            <button type="button" className="primary" onClick={() => void session.createNew()}>
              New drawing
            </button>
            {isSignedIn && (
              <button
                type="button"
                onClick={() => {
                  // That's where it will be.
                  chooseTab('home')
                  setOpen({ kind: 'new folder', parent: null })
                }}
              >
                New folder
              </button>
            )}
            <button type="button" onClick={() => void session.open()}>
              Open a file
            </button>
            <ImportButton />
          </FilesBar>
        )}

        <div className="home-files" ref={list}>
          {canStart && words.length === 0 && <Tip />}
          {canStart && words.length > 0 && (
            <section aria-label="Found files">
              <p role="status">{count === 0 ? 'Nothing found. Try fewer words.' : `${count} found`}</p>
              {count > 0 && <ColumnHeadings order={order} onOrder={chooseOrder} place="Where" />}
              <ul>
                {(order ? sortBy(found, order, ({ by }) => by, classifications) : found).map(({ drawing, file }) =>
                  drawing ? (
                    <li key={drawing.id}>
                      <DrawingRow drawing={drawing} item={itemOf({ kind: 'drawing', info: drawing })} place={pathOf(folders, drawing.folder)} />
                    </li>
                  ) : (
                    recentRow(file, '')
                  )
                )}
              </ul>
            </section>
          )}

          {canStart && words.length === 0 && tab === tabs[0] && templates.length > 0 && (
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

          {words.length === 0 && (tab === 'home' || tab === 'local') && files && files.drafts.length > 0 && (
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

          {(isSignedIn ? words.length === 0 && (tab === 'home' || tab === 'shared') : tab === 'home') && (
            <SharedDrawings
              shared={shared}
              order={order}
              onOrder={chooseOrder}
              isFromOthers={tab === 'shared'}
              itemOf={itemOf}
              dragged={dragged}
              onDrag={([one]) => {
                // One of several takes the others along.
                const together = sharedOf(selected)
                setDragged(one && together.some(({ info }) => info.id === one.info.id) ? together : one ? [one] : [])
              }}
              onDrop={(drop) => {
                setDragged([])
                if (dragged.length > 0) void move(dragged, drop)
              }}
              groups={groups}
            />
          )}

          {words.length === 0 && tab === 'deleted' && <DeletedDrawings shared={shared} order={order} onOrder={chooseOrder} itemOf={itemOfDeleted} />}

          {words.length === 0 && tab === 'local' && files && (
            <section aria-label="Local files">
              {/* Without tabs, or below drafts, it would look like more of the same. */}
              {(tabs.length === 1 || files.drafts.length > 0) && <h2>Local files</h2>}
              {files.recent.length === 0 ? <p>Drawings you save or open on this computer will appear here.</p> : <ColumnHeadings order={order} onOrder={chooseOrder} place="Folder" hasOwner={false} />}
              <ul>{sortFiles(files.recent).map((file) => recentRow(file))}</ul>
            </section>
          )}

          {words.length === 0 && tab !== 'deleted' && <Demo />}
        </div>
      </main>

      {menu && (
        <MenuAt position={menu.position} height={actionsOf(menu.items, startRenaming).length * 32 + 12} onClose={() => setMenu(null)}>
          {actionsOf(menu.items, startRenaming).map(({ label, title, run }) => (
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
          items={open.items}
          folders={folders}
          onClose={close}
          onMove={(folder) => {
            close()
            void move(open.items, { folder })
          }}
        />
      )}
      {open?.kind === 'share' && (
        <ShareDialog
          items={open.items}
          onClose={() => {
            close()
            void shared.refresh()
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
