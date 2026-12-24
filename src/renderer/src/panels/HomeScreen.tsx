import { useEffect, useState } from 'react'
import type { DraftInfo, FileInfo } from '../../../shared/api'
import { useServer } from '../document/server'
import { useSession } from '../document/useSession'
import { removeOwnItem, useOwnItems } from '../library/ownItems'
import { Demo } from './Demo'
import { ImportButton } from './ImportButton'
import { SharedDrawings } from './SharedDrawings'
import { Thumbnail } from './Thumbnail'

const formatDate = (time: number) =>
  new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function HomeScreen() {
  const { session } = useSession()
  const [files, setFiles] = useState<{ recent: FileInfo[]; drafts: DraftInfo[] } | null>(null)
  const refresh = () => void window.duranva.listFiles().then(setFiles)
  useEffect(refresh, [])
  const { isWebsite } = window.duranva
  // A website keeps drawings on the server, so there's nothing to do before signing in.
  const server = useServer()
  const canStart = !isWebsite || server.status === 'signed-in'
  const templates = useOwnItems().filter((item) => item.isTemplate)

  return (
    <main className="home" aria-label="Home">
      {canStart && (
        <div className="home-actions">
          <button type="button" className="primary" onClick={() => void session.createNew()}>
            New drawing
          </button>
          <button type="button" onClick={() => void session.open()}>
            Open a file
          </button>
          <ImportButton />
        </div>
      )}

      {canStart && templates.length > 0 && (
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

      {files && files.drafts.length > 0 && (
        <section aria-label="Drafts">
          <h2>Drafts</h2>
          <p>{isWebsite ? "Only in this browser, because it couldn't be sent to the server yet. Open it, then choose Share." : 'Kept safe on this computer, but not saved to a file yet.'}</p>
          <ul>
            {files.drafts.map(({ id, modified }) => (
              <li key={id}>
                <button type="button" className="file" onClick={() => void session.openDraft(id)}>
                  <b>Untitled</b>
                  <span>{formatDate(modified)}</span>
                </button>
                <button
                  type="button"
                  title={isWebsite ? 'Delete this draft for good' : 'Move this draft to the Recycle Bin'}
                  onClick={() => void window.duranva.removeDraft(id, true).then(refresh)}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <SharedDrawings />

      {!isWebsite && (
        <section aria-label="Recent files">
          <h2>Recent files</h2>
          {files?.recent.length === 0 && <p>Drawings you save or open will appear here.</p>}
          <ul>
            {files?.recent.map(({ path, name, modified }) => (
              <li key={path}>
                <button type="button" className="file" title={path} onClick={() => void session.open(path)}>
                  <b>{name}</b>
                  <span>{formatDate(modified)}</span>
                  <span className="path">{path}</span>
                </button>
                <button
                  type="button"
                  title="Take this off the list. The file stays where it is."
                  onClick={() => void window.duranva.forgetRecent(path).then(refresh)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Demo />
    </main>
  )
}
