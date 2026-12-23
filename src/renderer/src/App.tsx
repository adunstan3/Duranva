import { useCallback, useEffect, useState } from 'react'
import { Canvas } from './canvas/Canvas'
import { readableOn } from './scene/settings'
import { DocumentSession } from './document/session'
import { SessionContext, useSession } from './document/useSession'
import { connectClipboard } from './editor/clipboard'
import { Editor } from './editor/editor'
import { EditorContext, useEditor } from './editor/useEditor'
import { ContextMenu, type MenuPosition } from './panels/ContextMenu'
import { ExportDialog } from './panels/ExportDialog'
import { HomeScreen } from './panels/HomeScreen'
import { SidePanel } from './panels/SidePanel'
import { loadOwnItems } from './library/ownItems'
import { MarkingDialog } from './panels/MarkingDialog'
import { Notices } from './panels/Notices'
import { PropertyBar } from './panels/properties/PropertyBar'
import { Toolbar } from './panels/Toolbar'
import { ScaleDialog } from './panels/ScaleDialog'
import { SaveItemDialog } from './panels/SaveItemDialog'
import { Presenter } from './panels/Presenter'
import { RecordingNotice } from './panels/RecordButton'
import { TopBar } from './panels/TopBar'
import { VersionsDialog } from './panels/VersionsDialog'
import { ZoomControls } from './panels/ZoomControls'
import { Recorder } from './recording/recorder'

const editor = new Editor()
const session = new DocumentSession(editor, window.duranva)

const recorder = new Recorder(window.duranva, (message) => session.tell(message))

window.duranva.onClosing(async () => {
  await recorder.stop()
  await session.close()
})

async function openRequestedFile(): Promise<void> {
  const path = await window.duranva.takeRequestedFile()
  if (path) await session.open(path)
}
void loadOwnItems().catch(session.report)
window.duranva.onFileRequested(() => void openRequestedFile())
void openRequestedFile()

function onFileShortcut(event: KeyboardEvent): void {
  if (!event.ctrlKey || event.altKey) return
  const key = event.key.toLowerCase()
  if (key === 's') void (event.shiftKey ? session.saveAs() : session.save())
  else if (key === 'o' && !event.shiftKey) void session.open()
  else if (key === 'n' && !event.shiftKey) void session.createNew()
  else return
  event.preventDefault()
}

function Workspace() {
  const { state } = useSession()
  const { dialog, scene } = useEditor().state
  const { marking } = scene.settings
  const [menu, setMenu] = useState<MenuPosition | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])

  useEffect(() => connectClipboard(editor, session.report), [])
  useEffect(() => {
    window.addEventListener('keydown', onFileShortcut, true)
    return () => window.removeEventListener('keydown', onFileShortcut, true)
  }, [])

  return (
    <div className={state.location ? 'app' : 'app at-home'}>
      <TopBar recorder={recorder} />
      {state.location ? (
        <>
          <PropertyBar />
          <SidePanel onMenu={setMenu} />
          <main className="workspace" aria-label="Canvas">
            <Canvas onMenu={setMenu} />
            <Toolbar />
            {marking && (
              <span className="marking-tag" style={{ background: marking.colour, color: readableOn(marking.colour) }}>
                {marking.text}
              </span>
            )}
            <ZoomControls />
          </main>
        </>
      ) : (
        <HomeScreen />
      )}
      <Notices />
      <RecordingNotice recorder={recorder} />
      {state.location && dialog === 'export' && <ExportDialog />}
      {state.location && dialog === 'marking' && <MarkingDialog />}
      {state.location && dialog === 'scale' && <ScaleDialog />}
      {state.location && (dialog === 'save-item' || dialog === 'save-template') && <SaveItemDialog asTemplate={dialog === 'save-template'} />}
      {state.location && dialog === 'versions' && <VersionsDialog />}
      {state.location && dialog === 'present' && <Presenter />}
      {menu && <ContextMenu position={menu} onClose={closeMenu} />}
    </div>
  )
}

export function App() {
  return (
    <SessionContext value={session}>
      <EditorContext value={editor}>
        <Workspace />
      </EditorContext>
    </SessionContext>
  )
}
