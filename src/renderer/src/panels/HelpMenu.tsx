import { useEffect, useState } from 'react'
import type { UpdateState } from '../../../shared/api'
import { useSession } from '../document/useSession'
import { helpCommands, shortcutOf } from '../editor/commands'
import { useEditor } from '../editor/useEditor'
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

/** Help and the version. A button beside it says when there's a newer one. */
export function HelpMenu() {
  const { open, setOpen, root } = usePopover()
  const { editor } = useEditor()
  const { session } = useSession()
  const [showsVersion, setShowsVersion] = useState(false)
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
    return stop
  }, [api])

  const toggle = (withVersion: boolean) => {
    setShowsVersion(withVersion)
    setOpen(!open)
  }

  return (
    <div className="popover-root help" ref={root}>
      <button type="button" aria-expanded={open} onClick={() => toggle(false)}>
        Help
      </button>
      {state.status === 'available' && (
        <button type="button" className="has-update" title="Version and updates" onClick={() => toggle(true)}>
          Update to v{state.version}
        </button>
      )}
      {open && (
        <div className="popover tools-menu" role="dialog" aria-label="Help">
          {helpCommands.map((command) => (
            <button
              key={command.label}
              type="button"
              onClick={() => {
                setOpen(false)
                command.run(editor, session)
              }}
            >
              <span>{command.label}</span>
              {shortcutOf(command) && <kbd>{shortcutOf(command)}</kbd>}
            </button>
          ))}
          {api.isWebsite ? (
            <p className="website-version">Duranva {version}</p>
          ) : (
            <>
              <button type="button" aria-expanded={showsVersion} onClick={() => setShowsVersion(!showsVersion)}>
                <span>Version and updates</span>
                <span aria-hidden="true">{showsVersion ? '▾' : '▸'}</span>
              </button>
              {showsVersion && (
                <section className="version" aria-label="Version and updates">
                  <b>Duranva {version}</b>
                  <p role="status">{describe(state)}</p>
                  {/* These stay put, so that a click on one never lands on another that took its place. */}
                  <button type="button" disabled={isBusy} onClick={() => void api.checkForUpdates(false)}>
                    Check for updates
                  </button>
                  <button type="button" disabled={isBusy} onClick={() => void api.installUpdateFile()}>
                    Install from a file
                  </button>
                  {previous && (
                    <button type="button" disabled={isBusy} onClick={() => void api.installPreviousVersion()}>
                      Return to version {previous}
                    </button>
                  )}
                  {state.status === 'available' && (
                    <button type="button" className="primary" onClick={() => void api.installUpdate()}>
                      Update and restart
                    </button>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
