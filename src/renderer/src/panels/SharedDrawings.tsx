import { useCallback, useEffect, useState } from 'react'
import type { Answer, DrawingInfo, FolderInfo } from '../../../shared/sharing'
import { refreshServer, useServer } from '../document/server'
import { useSession } from '../document/useSession'
import { Dialog } from './Dialog'
import { Members } from './Members'
import { Mentions } from './Mentions'
import { SignIn } from './SignIn'

const formatDate = (time: string) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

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
    if (name) await run(window.duranva.server.createFolder(name))
  }

  const row = (drawing: DrawingInfo) => (
    <li key={drawing.id}>
      <button type="button" className="file" onClick={() => void session.openShared(drawing.id)}>
        <b>{drawing.name}</b>
        <span>{formatDate(drawing.changedAt)}</span>
        <span className="path">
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

  return (
    <>
      {drawings && loose.length === 0 && folders.length === 0 && <p>Drawings you share, or that others share with you, will appear here.</p>}
      <ul>{loose.map(row)}</ul>
      {folders.map((folder) => {
        const inside = present.filter((drawing) => drawing.folder === folder.id)
        return (
          <section key={folder.id} className="shared-folder" aria-label={`Folder ${folder.name}`}>
            <div className="shared-heading">
              <h3>{folder.name}</h3>
              <button type="button" onClick={() => setManaged(folder)}>
                People
              </button>
              {folder.role === 'owner' && inside.length === 0 && (
                <button type="button" aria-label={`Delete folder ${folder.name}`} onClick={() => void run(window.duranva.server.removeFolder(folder.id))}>
                  Delete
                </button>
              )}
            </div>
            {inside.length === 0 && <p>Nothing in this folder yet.</p>}
            <ul>{inside.map(row)}</ul>
          </section>
        )
      })}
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
