import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Answer, DrawingInfo, FolderInfo } from '../../../shared/sharing'
import { refreshServer, useServer } from '../document/server'
import { useSession } from '../document/useSession'
import { Dialog } from './Dialog'
import { Members } from './Members'
import { Mentions } from './Mentions'
import { SignIn } from './SignIn'

const formatDate = (time: string) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** With more drawings than this, folders start closed, and the latest drawings come first. */
const fewDrawings = 15
const latestShown = 5

/** The part of the home screen for drawings on the server. Not there if the app has no server. */
export function SharedDrawings() {
  const server = useServer()
  useEffect(() => void refreshServer(), [])
  if (server.status === 'none') return null
  return (
    <section aria-label="Shared drawings">
      <div className="shared-heading">
        <h2>Shared drawings</h2>
        {server.status === 'signed-in' && (
          <>
            <Mentions key={server.person.id} />
            <span>{server.person.name}</span>
            <button type="button" onClick={() => void window.duranva.server.signOut().then(refreshServer)}>
              Sign out
            </button>
          </>
        )}
      </div>
      {server.status === 'signed-in' ? <Lists key={server.person.id} /> : <SignIn />}
    </section>
  )
}

function Lists() {
  const { session } = useSession()
  const [drawings, setDrawings] = useState<readonly DrawingInfo[] | null>(null)
  const [folders, setFolders] = useState<readonly FolderInfo[]>([])
  const [managed, setManaged] = useState<FolderInfo | null>(null)
  const [newFolder, setNewFolder] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [isByName, setIsByName] = useState(false)

  const refresh = useCallback(async () => {
    const [all, inFolders] = await Promise.all([window.duranva.server.listDrawings(), window.duranva.server.listFolders()])
    if (all.ok) setDrawings(all.value)
    if (inFolders.ok) setFolders(inFolders.value)
    // Also shows when the sign-in has ended or the server is gone.
    if (!all.ok) await refreshServer()
  }, [])
  useEffect(() => {
    void refresh()
    // Others may have shared something in the meantime.
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh])

  const run = async (request: Promise<Answer<unknown>>) => {
    const answer = await request
    if (!answer.ok) session.report(new Error(answer.message))
    await refresh()
  }
  const createFolder = async () => {
    const name = newFolder?.trim()
    setNewFolder(null)
    if (name) await run(window.duranva.server.createFolder(name, null))
  }

  const folderName = ({ folder }: DrawingInfo) => folders.find(({ id }) => id === folder)?.name ?? ''
  const row = (drawing: DrawingInfo, showsFolder = false) => (
    <li key={drawing.id}>
      <button type="button" className="file" onClick={() => void session.openShared(drawing.id)}>
        <b>{drawing.name}</b>
        <span>{formatDate(drawing.changedAt)}</span>
        <span className="path">
          {showsFolder && folderName(drawing) && `${folderName(drawing)} · `}
          {drawing.marking} · Changed by {drawing.changedBy}
          {drawing.role === 'viewer' && ' · You can only look'}
        </span>
      </button>
      {drawing.role === 'owner' && (
        <>
          {folders.length > 0 && (
            <select aria-label={`Folder of ${drawing.name}`} value={drawing.folder ?? ''} onChange={(event) => void run(window.duranva.server.moveDrawing(drawing.id, event.target.value || null))}>
              <option value="">No folder</option>
              {folders
                .filter(({ id, role }) => role !== 'viewer' || id === drawing.folder)
                .map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
            </select>
          )}
          <button type="button" aria-label={`Delete ${drawing.name}`} title="It can be brought back for 30 days." onClick={() => void run(window.duranva.server.removeDrawing(drawing.id))}>
            Delete
          </button>
        </>
      )}
    </li>
  )

  const present = drawings?.filter(({ deletedAt }) => !deletedAt) ?? []
  const deleted = drawings?.filter(({ deletedAt }) => deletedAt) ?? []
  const known = new Set(folders.map(({ id }) => id))
  // Someone can have access to a drawing without being in its folder.
  const loose = present.filter(({ folder }) => !folder || !known.has(folder))
  const own = loose.filter(({ role }) => role === 'owner')
  const fromOthers = loose.filter(({ role }) => role !== 'owner')
  const isLong = present.length > fewDrawings
  // They come with the latest change first.
  const sorted = (some: readonly DrawingInfo[]) => (isByName ? some.toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) : some)
  const rows = (some: readonly DrawingInfo[]) => <ul>{sorted(some).map((drawing) => row(drawing))}</ul>
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const found = present.filter((drawing) => {
    const text = `${drawing.name} ${folderName(drawing)} ${drawing.changedBy}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })

  return (
    <>
      {drawings && loose.length === 0 && folders.length === 0 && <p>Drawings you share, or that others share with you, will appear here.</p>}
      {present.length > 0 && (
        <div className="shared-tools">
          <input type="search" aria-label="Find a shared drawing" placeholder="Find by name, folder or person" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && setSearch('')} />
          <select aria-label="Sort shared drawings" value={isByName ? 'name' : 'latest'} onChange={(event) => setIsByName(event.target.value === 'name')}>
            <option value="latest">Last changed first</option>
            <option value="name">By name</option>
          </select>
        </div>
      )}
      {words.length > 0 ? (
        <section aria-label="Found drawings">
          <p role="status">{found.length === 0 ? 'Nothing found. Try fewer words.' : `${found.length} found`}</p>
          <ul>{sorted(found).map((drawing) => row(drawing, true))}</ul>
        </section>
      ) : (
        <>
          {isLong && (
            <section aria-label="Changed lately">
              <h3>Changed lately</h3>
              <ul>{present.slice(0, latestShown).map((drawing) => row(drawing, true))}</ul>
            </section>
          )}
          {folders.toSorted((a, b) => a.name.localeCompare(b.name)).map((folder) => {
            const inside = present.filter((drawing) => drawing.folder === folder.id)
            return (
              <Group
                key={folder.id}
                id={folder.id}
                label={`Folder ${folder.name}`}
                name={folder.name}
                count={inside.length}
                startsOpen={!isLong}
                actions={
                  <>
                    <button type="button" aria-label={`People in ${folder.name}`} onClick={() => setManaged(folder)}>
                      People
                    </button>
                    {folder.role === 'owner' && inside.length === 0 && (
                      <button type="button" aria-label={`Delete folder ${folder.name}`} onClick={() => void run(window.duranva.server.removeFolder(folder.id))}>
                        Delete
                      </button>
                    )}
                  </>
                }
              >
                {inside.length === 0 ? <p>Nothing in this folder yet.</p> : rows(inside)}
              </Group>
            )
          })}
          {own.length > 0 && (
            <Group id="own" label="Your drawings" name="Your drawings" count={own.length} startsOpen={!isLong}>
              {rows(own)}
            </Group>
          )}
          {fromOthers.length > 0 && (
            <Group id="others" label="Shared with you" name="Shared with you" count={fromOthers.length} startsOpen={!isLong}>
              {rows(fromOthers)}
            </Group>
          )}
        </>
      )}
      {newFolder === null ? (
        <button type="button" className="new-folder" onClick={() => setNewFolder('')}>
          New team folder
        </button>
      ) : (
        <form
          className="new-folder"
          onSubmit={(event) => {
            event.preventDefault()
            void createFolder()
          }}
        >
          <input type="text" aria-label="Folder name" autoFocus maxLength={200} value={newFolder} onChange={(event) => setNewFolder(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && setNewFolder(null)} />
          <button type="submit">Create</button>
        </form>
      )}
      {deleted.length > 0 && (
        <details>
          <summary>Deleted ({deleted.length})</summary>
          <ul>
            {deleted.map(({ id, name }) => (
              <li key={id}>
                <span className="file">
                  <b>{name}</b>
                </span>
                <button type="button" aria-label={`Restore ${name}`} onClick={() => void run(window.duranva.server.restoreDrawing(id))}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {managed && (
        <Dialog
          title={`People in “${managed.name}”`}
          onClose={() => {
            setManaged(null)
            void refresh()
          }}
        >
          <p>They can use every drawing in this folder.</p>
          <Members kind="folder" id={managed.id} isOwner={managed.role === 'owner'} onLeave={() => setManaged(null)} />
        </Dialog>
      )}
    </>
  )
}

const openGroupsKey = 'duranva.sharedGroups'

/** What was opened or closed by hand, so that it's the same the next time. */
function readGroups(): Record<string, boolean> {
  try {
    return (JSON.parse(localStorage.getItem(openGroupsKey) ?? '{}') as Record<string, boolean> | null) ?? {}
  } catch {
    return {}
  }
}

function Group({ id, label, name, count, startsOpen, actions, children }: { id: string; label: string; name: string; count: number; startsOpen: boolean; actions?: ReactNode; children: ReactNode }) {
  const [chosen, setChosen] = useState(() => readGroups()[id])
  const isOpen = chosen ?? startsOpen
  const toggle = () => {
    setChosen(!isOpen)
    localStorage.setItem(openGroupsKey, JSON.stringify({ ...readGroups(), [id]: !isOpen }))
  }
  return (
    <section className="shared-folder" aria-label={label}>
      <div className="shared-heading">
        <h3>
          <button type="button" className="group-name" aria-expanded={isOpen} onClick={toggle}>
            <span aria-hidden>{isOpen ? '▾' : '▸'}</span> {name} <small>{count}</small>
          </button>
        </h3>
        {actions}
      </div>
      {isOpen && children}
    </section>
  )
}
