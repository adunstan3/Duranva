import logo from '@branding/duranva-logo-white.svg'
import type { SaveStatus } from '../document/session'
import { useSession } from '../document/useSession'
import type { Recorder } from '../recording/recorder'
import { DocumentName } from './DocumentName'
import { FileMenu } from './FileMenu'
import { HelpMenu } from './HelpMenu'
import { RecordButton } from './RecordButton'
import { ToolsMenu } from './ToolsMenu'
import { ViewMenu } from './ViewMenu'

const statusText: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Saving soon…',
  saving: 'Saving…',
  conflict: 'Not saved',
  failed: 'Not saved'
}

export function TopBar({ recorder }: { recorder: Recorder }) {
  const { session, state: document } = useSession()
  const { location, status } = document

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
              <ToolsMenu />
            </>
          )}
          <HelpMenu />
        </div>
      </div>
      <DocumentName />
      <div className="bar-end">
        {location && <span role="status">{statusText[status]}</span>}
        <RecordButton recorder={recorder} />
      </div>
    </header>
  )
}
