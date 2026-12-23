import { useEffect, useState } from 'react'
import type { UpdateState } from '../../../shared/api'
import { Dialog } from './Dialog'

/** Looks for an update when the app starts, and offers it. "Not now" lasts until the next start. */
export function UpdateDialog() {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<UpdateState>({ status: 'idle' })
  const api = window.duranva

  useEffect(() => {
    const stop = api.onUpdateChanged(setState)
    void api
      .checkForUpdates(true)
      .then(() => api.getUpdateState())
      .then((found) => {
        setState(found)
        if (found.status === 'available') setOpen(true)
      })
    return stop
  }, [api])

  if (!open) return null
  const close = () => setOpen(false)
  const isDownloading = state.status === 'downloading'
  const canUpdate = state.status === 'available'
  return (
    <Dialog
      title="There's an update available"
      onClose={close}
      footer={
        <>
          {/* First, so that a stray Enter never starts the update. */}
          <button type="button" disabled={isDownloading} onClick={close}>
            Not now
          </button>
          <button type="button" className="primary" disabled={!canUpdate} onClick={() => void api.installUpdate()}>
            Update
          </button>
        </>
      }
    >
      {'notes' in state && (
        <>
          <p>Duranva {state.version} is ready to install.</p>
          {state.notes.length > 0 && (
            <>
              <h3 id="whats-new">What’s new</h3>
              <ul className="whats-new" aria-labelledby="whats-new">
                {state.notes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <p role="status">
        {isDownloading
          ? `Downloading: ${state.percent}%`
          : state.status === 'failed'
            ? state.message
            : 'Your work is saved first, then Duranva restarts.'}
      </p>
    </Dialog>
  )
}
