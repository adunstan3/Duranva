import { useEffect, useState } from 'react'
import type { UpdateState } from '../../../shared/api'
import { useEditor } from '../editor/useEditor'
import { openFeedback } from '../feedback/report'
import { usePopover } from './usePopover'

function describe(state: UpdateState): string {
  switch (state.status) {
    case 'idle':
      return 'Updates are checked each time Duranva starts.'
    case 'checking':
      return 'Checking for updates…'
    case 'current':
      return 'You have the latest version.'
    case 'available':
      return `Version ${state.version} is ready. Your work is saved before Duranva restarts.`
    case 'downloading':
      return `Downloading version ${state.version}: ${state.percent}%`
    case 'failed':
      return state.message
  }
}

/** Shows the version, and lights up when there's a newer one. */
export function UpdateButton() {
  const { open, setOpen, root } = usePopover()
  const { editor } = useEditor()
  const [version, setVersion] = useState('')
  const [state, setState] = useState<UpdateState>({ status: 'idle' })
  const [previous, setPrevious] = useState<string | null>(null)
  const api = window.duranva
  const isBusy = state.status === 'checking' || state.status === 'downloading'

  useEffect(() => {
    const stop = api.onUpdateChanged(setState)
    void api.getVersion().then(setVersion)
    void api.getPreviousVersion().then(setPrevious)
    void api.getUpdateState().then(setState)
    void api.checkForUpdates(true)
    return stop
  }, [api])

  if (!version) return null
  return (
    <div className="popover-root updates" ref={root}>
      <button
        type="button"
        className={state.status === 'available' ? 'has-update' : undefined}
        title="Version and updates"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {state.status === 'available' ? `Update to v${state.version}` : `v${version}`}
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label="Updates">
          <b>Duranva {version}</b>
          <p role="status">{describe(state)}</p>
          {/* These stay put, so that a click on one never lands on another that took its place. */}
          <button type="button" disabled={isBusy} onClick={() => void api.checkForUpdates(false)}>
            Check for updates
          </button>
          <button type="button" disabled={isBusy} onClick={() => void api.installUpdateFile()}>
            Install from a file…
          </button>
          {previous && (
            <button type="button" disabled={isBusy} onClick={() => void api.installPreviousVersion()}>
              Return to version {previous}…
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              void openFeedback(editor)
            }}
          >
            Report a problem…
          </button>
          {state.status === 'available' && (
            <button type="button" className="primary" onClick={() => void api.installUpdate()}>
              Update and restart
            </button>
          )}
        </div>
      )}
    </div>
  )
}
