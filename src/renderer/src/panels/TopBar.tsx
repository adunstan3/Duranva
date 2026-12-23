import logo from '@branding/duranva-logo-white.svg'
import type { SaveStatus } from '../document/session'
import { useSession } from '../document/useSession'
import { keysHint } from '../editor/commands'
import { usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'
import type { Recorder } from '../recording/recorder'
import { FileMenu } from './FileMenu'
import { HelpMenu } from './HelpMenu'
import { RecordButton } from './RecordButton'
import { PanelButtons, type Panel } from './SidePanel'
import { ToolsMenu } from './ToolsMenu'
import { ViewMenu } from './ViewMenu'

const statusText: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Saving soon…',
  saving: 'Saving…',
  conflict: 'Not saved',
  failed: 'Not saved'
}

interface Props {
  recorder: Recorder
  panel: Panel | null
  onPanel: (panel: Panel | null) => void
}

export function TopBar({ recorder, panel, onPanel }: Props) {
  const { editor, state } = useEditor()
  const { session, state: document } = useSession()
  const { location, status } = document
  // Shown in the tooltips.
  usePreferences()

  return (
    <header className="top-bar">
      <div className="bar-start">
        <h1>
          {location ? (
            <button type="button" className="home-button" aria-label="Your files" title="Save and go to your files" onClick={() => void session.goHome()}>
              <img className="logo" src={logo} alt="Duranva" />
            </button>
          ) : (
            <img className="logo" src={logo} alt="Duranva" />
          )}
        </h1>
        <div className="actions" onMouseDown={(event) => event.preventDefault()}>
          {location && (
            <>
              <FileMenu />
              <ViewMenu />
              <PanelButtons panel={panel} onChange={onPanel} />
              <ToolsMenu />
            </>
          )}
          <HelpMenu />
        </div>
      </div>
      {location && <b className="document-name">{'file' in location ? location.file.name : 'Untitled draft'}</b>}
      <div className="bar-end">
        {location && <span role="status">{statusText[status]}</span>}
        {location && (
          <div className="actions" onMouseDown={(event) => event.preventDefault()}>
            <button type="button" className="icon-button" aria-label="Undo" title={'Undo' + keysHint('Undo')} disabled={!state.canUndo} onClick={() => editor.undo()}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
              </svg>
            </button>
            <button type="button" className="icon-button" aria-label="Redo" title={'Redo' + keysHint('Redo')} disabled={!state.canRedo} onClick={() => editor.redo()}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
              </svg>
            </button>
          </div>
        )}
        <RecordButton recorder={recorder} />
      </div>
    </header>
  )
}
