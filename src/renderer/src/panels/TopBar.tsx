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
import { ToolsMenu } from './ToolsMenu'

const statusText: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Saving soon…',
  saving: 'Saving…',
  conflict: 'Not saved',
  failed: 'Not saved'
}

export function TopBar({ recorder }: { recorder: Recorder }) {
  const { editor, state } = useEditor()
  const { session, state: document } = useSession()
  const { location, status } = document
  // Shown in the tooltips.
  usePreferences()

  return (
    <header className="top-bar">
      <h1>
        {location ? (
          <button type="button" className="home-button" aria-label="Your files" title="Save and go to your files" onClick={() => void session.goHome()}>
            <img className="logo" src={logo} alt="Duranva" />
          </button>
        ) : (
          <img className="logo" src={logo} alt="Duranva" />
        )}
      </h1>
      {location && (
        <>
          <div className="actions" onMouseDown={(event) => event.preventDefault()}>
            <FileMenu />
            <ToolsMenu />
            <button type="button" title={'Undo' + keysHint('Undo')} disabled={!state.canUndo} onClick={() => editor.undo()}>
              Undo
            </button>
            <button type="button" title={'Redo' + keysHint('Redo')} disabled={!state.canRedo} onClick={() => editor.redo()}>
              Redo
            </button>
          </div>
          <span className="document-name">
            <b>{'file' in location ? location.file.name : 'Untitled draft'}</b>
            <span role="status">{statusText[status]}</span>
          </span>
        </>
      )}
      <RecordButton recorder={recorder} />
      <HelpMenu />
    </header>
  )
}
