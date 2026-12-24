import { useCallback, useEffect, useState } from 'react'
import { Canvas } from './canvas/Canvas'
import { LivePeople } from './canvas/LivePeople'
import { CommentPins } from './comments/CommentPins'
import { followAddress } from './document/address'
import { refreshServer } from './document/server'
import { DocumentSession } from './document/session'
import { SessionContext, useSession } from './document/useSession'
import { findCommand } from './editor/commands'
import { watchConnection } from './editor/connection'
import { connectAgents } from './agents/protocol'
import { connectClipboard } from './editor/clipboard'
import { Editor } from './editor/editor'
import { usePreferences } from './editor/preferences'
import { addTikz } from './tikz/add'
import { EditorContext, useEditor } from './editor/useEditor'
import { AgentsDialog } from './panels/AgentsDialog'
import { ContextMenu, type MenuPosition } from './panels/ContextMenu'
import { EquationDialog } from './equations/EquationDialog'
import { ExportDialog } from './panels/ExportDialog'
import { HomeScreen } from './panels/HomeScreen'
import { PanelButtons, SidePanel, type Panel } from './panels/SidePanel'
import { loadOwnItems } from './library/ownItems'
import { MarkingChangeDialog } from './panels/MarkingChangeDialog'
import { CutoutDialog } from './panels/CutoutDialog'
import { PasteDialog } from './panels/PasteDialog'
import { MarkingDialog } from './panels/MarkingDialog'
import { MarkingStrip } from './panels/MarkingStrip'
import { OnlineWarning } from './panels/OnlineWarning'
import { Notices } from './panels/Notices'
import { ViewOnlyNotice } from './panels/ViewOnlyNotice'
import { PropertyBar } from './panels/properties/PropertyBar'
import { RefusedDialog } from './panels/RefusedDialog'
import { SectionReel } from './panels/SectionReel'
import { ShareDialog } from './panels/ShareDialog'
import { SaveItemDialog } from './panels/SaveItemDialog'
import { Presenter } from './panels/Presenter'
import { RecordingNotice } from './panels/RecordButton'
import { Toolbar } from './panels/Toolbar'
import { TopBar } from './panels/TopBar'
import { SearchDialog } from './panels/SearchDialog'
import { FindPanel } from './panels/FindPanel'
import { OverviewMap } from './panels/OverviewMap'
import { ShortcutsDialog } from './panels/ShortcutsDialog'
import { CrashScreen } from './feedback/CrashScreen'
import { FeedbackDialog } from './feedback/FeedbackDialog'
import { SpellingPanel } from './panels/SpellingPanel'
import { UpdateDialog } from './panels/UpdateDialog'
import { VersionsDialog } from './panels/VersionsDialog'
import { ZoomIndicator } from './panels/ZoomIndicator'
import { Recorder } from './recording/recorder'
import { Tutorial } from './tutorial/Tutorial'

const editor = new Editor()
const session = new DocumentSession(editor, window.duranva)

const recorder = new Recorder(window.duranva, (message) => session.tell(message))

window.duranva.onClosing(async () => {
  await recorder.stop()
  await session.close()
}, () => session.isSafe)
if (window.duranva.isWebsite) followAddress(session)

async function openRequestedFile(): Promise<void> {
  const path = await window.duranva.takeRequestedFile()
  if (path) await session.open(path)
}
/** Code that can't be turned into shapes is still text. */
function pasteCode(code: string): void {
  try {
    addTikz(editor, session, code)
  } catch {
    editor.addText(code)
  }
}
watchConnection()
connectAgents(editor, session)
void refreshServer()
void loadOwnItems().catch(session.report)
window.duranva.onFileRequested(() => void openRequestedFile())
void openRequestedFile()

/** These work everywhere, even on the home screen and while typing. */
const fileCommands = ['New drawing', 'Open a file', 'Save', 'Save as']

function onFileShortcut(event: KeyboardEvent): void {
  // Plain letters are for typing. The shortcuts window needs to see every key itself.
  if (event.altKey || (!event.ctrlKey && event.key.length === 1) || editor.getState().dialog === 'shortcuts') return
  const command = findCommand(event, editor)
  if (!command || !fileCommands.includes(command.label)) return
  command.run(editor, session)
  event.preventDefault()
}

function Workspace() {
  const { state } = useSession()
  const { camera, dialog, scene, selection, limits, focused } = useEditor().state
  const { map } = usePreferences()
  const chosen = scene.elements[selection[0] ?? '']
  const [menu, setMenu] = useState<MenuPosition | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])

  useEffect(() => connectClipboard(editor, session.report, pasteCode), [])
  useEffect(() => {
    window.addEventListener('keydown', onFileShortcut, true)
    return () => window.removeEventListener('keydown', onFileShortcut, true)
  }, [])

  return (
    <div className={state.location ? 'app' : 'app at-home'}>
      <TopBar recorder={recorder} />
      {state.location ? (
        <>
          <div className="rail">
            <PanelButtons panel={panel} onChange={setPanel} />
            {!limits.isReadOnly && <Toolbar />}
          </div>
          {panel && (panel !== 'comments' || state.comments) && <SidePanel panel={panel} onClose={() => setPanel(null)} onMenu={setMenu} />}
          <main className="workspace" aria-label="Canvas">
            <MarkingStrip canChange={!limits.isReadOnly} />
            <div className="canvas-area">
              <Canvas onMenu={setMenu} />
              {state.live && <LivePeople live={state.live} />}
              {state.live && state.comments && <CommentPins key={state.comments.drawing} comments={state.comments} isOwner={state.live.info.role === 'owner'} />}
              {!limits.isReadOnly && <PropertyBar />}
              {focused && <SectionReel />}
              {map && <OverviewMap />}
              <ZoomIndicator zoom={camera.zoom} />
              {dialog === 'find' && <FindPanel />}
              {dialog === 'spelling' && <SpellingPanel />}
            </div>
            <MarkingStrip canChange={!limits.isReadOnly} />
          </main>
        </>
      ) : (
        <HomeScreen />
      )}
      <Notices />
      <ViewOnlyNotice />
      <RecordingNotice recorder={recorder} />
      {state.location && dialog === 'export' && <ExportDialog />}
      {state.location && dialog === 'marking' && <MarkingDialog />}
      {state.location && dialog === 'marking-change' && <MarkingChangeDialog />}
      {state.location && dialog === 'online' && <OnlineWarning />}
      {state.location && dialog === 'cutout' && chosen?.uncut && <CutoutDialog image={chosen} />}
      {state.location && dialog === 'paste' && <PasteDialog />}
      {state.location && dialog === 'refused' && <RefusedDialog />}
      {state.location && dialog === 'share' && <ShareDialog />}
      {state.location && (dialog === 'save-item' || dialog === 'save-template') && <SaveItemDialog asTemplate={dialog === 'save-template'} />}
      {state.location && dialog === 'versions' && <VersionsDialog />}
      {state.location && dialog === 'search' && <SearchDialog />}
      {state.location && dialog === 'equation' && <EquationDialog element={chosen?.equation ? chosen : null} />}
      {dialog === 'agents' && <AgentsDialog />}
      {dialog === 'shortcuts' && <ShortcutsDialog />}
      {state.location && dialog === 'present' && <Presenter />}
      <UpdateDialog />
      <Tutorial />
      {menu && <ContextMenu position={menu} onClose={closeMenu} />}
    </div>
  )
}

/** Outside the rest of the interface, so that a problem there can still be reported. */
const Feedback = () => useEditor().state.dialog === 'feedback' && <FeedbackDialog />

export function App() {
  return (
    <SessionContext value={session}>
      <EditorContext value={editor}>
        <CrashScreen editor={editor} session={session}>
          <Workspace />
        </CrashScreen>
        <Feedback />
      </EditorContext>
    </SessionContext>
  )
}
