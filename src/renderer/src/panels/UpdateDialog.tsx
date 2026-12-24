import { useEffect, useState } from 'react'
import type { UpdateState } from '../../../shared/api'
import { CloseIcon } from './CloseIcon'
import { Dialog } from './Dialog'

const minute = 60_000

/**
 * Looks for an update when the app starts, and offers it. After that it looks every minute, and only
 * shows a small message in the corner, because someone is at work. "Not now" lasts until the next start.
 */
export function UpdateDialog() {
  const [open, setOpen] = useState(false)
  const [isAnnounced, setAnnounced] = useState(false)
  const [state, setState] = useState<UpdateState>({ status: 'idle' })
  const api = window.duranva

  useEffect(() => {
    const stop = api.onUpdateChanged(setState)
    let timer = 0
    const look = async (show: (value: true) => void) => {
      await api.checkForUpdates(true)
      const found = await api.getUpdateState()
      setState(found)
      if (found.status !== 'available') return
      // One message is enough, so there's nothing left to look for.
      window.clearInterval(timer)
      show(true)
    }
    timer = window.setInterval(() => void look(setAnnounced), minute)
    void look(setOpen)
    return () => {
      window.clearInterval(timer)
      stop()
    }
  }, [api])

  if (!open) {
    if (!isAnnounced || state.status !== 'available') return null
    return (
      <div className="update-popup" role="status" aria-label="Update">
        <p>
          <b>Duranva {state.version} is available</b>
          Update whenever it suits you.
        </p>
        <button type="button" onClick={() => setOpen(true)}>
          See what’s new
        </button>
        <button type="button" className="close" aria-label="Not now" title="Not now" onClick={() => setAnnounced(false)}>
          <CloseIcon />
        </button>
      </div>
    )
  }
  const close = () => {
    setOpen(false)
    setAnnounced(false)
  }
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
