import { useEffect, useState } from 'react'
import logo from '@branding/durandal-d-white.svg'
import type { SaveStatus } from '../document/session'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'

const statusText: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Saving soon…',
  saving: 'Saving…',
  conflict: 'Not saved',
  failed: 'Not saved'
}

export function TopBar() {
  const { editor, state } = useEditor()
  const { session, state: document } = useSession()
  const [version, setVersion] = useState('')
  const { location, status } = document

  useEffect(() => {
    void window.duranva.getVersion().then(setVersion)
  }, [])

  return (
    <header className="top-bar">
      <img className="logo" src={logo} alt="Durandal" />
      <h1>Duranva</h1>
      {location && (
        <>
          <div className="actions" onMouseDown={(event) => event.preventDefault()}>
            <button type="button" title="Save and go to your files" onClick={() => void session.goHome()}>
              Files
            </button>
            <button type="button" title="Save (Ctrl+S)" onClick={() => void session.save()}>
              Save
            </button>
            <button type="button" title="Save a copy (Ctrl+Shift+S)" onClick={() => void session.saveAs()}>
              Save as…
            </button>
            <button type="button" title="Export or print (Ctrl+E)" onClick={() => editor.openDialog('export')}>
              Export
            </button>
            <button type="button" title="Undo (Ctrl+Z)" disabled={!state.canUndo} onClick={() => editor.undo()}>
              Undo
            </button>
            <button type="button" title="Redo (Ctrl+Y)" disabled={!state.canRedo} onClick={() => editor.redo()}>
              Redo
            </button>
          </div>
          <span className="document-name">
            <b>{'file' in location ? location.file.name : 'Untitled draft'}</b>
            <span role="status">{statusText[status]}</span>
          </span>
        </>
      )}
      {version && <span className="version">v{version}</span>}
    </header>
  )
}
