import { useCallback, useEffect, useState } from 'react'
import logo from '@branding/durandal-d-white.svg'
import { Canvas } from './canvas/Canvas'
import { Editor } from './editor/editor'
import { EditorContext, useEditor } from './editor/useEditor'
import { connectClipboard } from './editor/clipboard'
import { ContextMenu, type MenuPosition } from './panels/ContextMenu'
import { LayersPanel } from './panels/LayersPanel'
import { PropertyBar } from './panels/properties/PropertyBar'
import { Toolbar } from './panels/Toolbar'
import { ZoomControls } from './panels/ZoomControls'

const editor = new Editor()

function TopBar() {
  const { editor, state } = useEditor()
  const [version, setVersion] = useState('')

  useEffect(() => {
    void window.duranva.getVersion().then(setVersion)
  }, [])

  return (
    <header className="top-bar">
      <img className="logo" src={logo} alt="Durandal" />
      <h1>Duranva</h1>
      <div className="history" onMouseDown={(event) => event.preventDefault()}>
        <button type="button" title="Undo (Ctrl+Z)" disabled={!state.canUndo} onClick={() => editor.undo()}>
          Undo
        </button>
        <button type="button" title="Redo (Ctrl+Y)" disabled={!state.canRedo} onClick={() => editor.redo()}>
          Redo
        </button>
      </div>
      {version && <span className="version">v{version}</span>}
    </header>
  )
}

export function App() {
  const [menu, setMenu] = useState<MenuPosition | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])

  useEffect(() => connectClipboard(editor), [])

  return (
    <EditorContext value={editor}>
      <div className="app">
        <TopBar />
        <PropertyBar />
        <LayersPanel onMenu={setMenu} />
        <main className="workspace" aria-label="Canvas">
          <Canvas onMenu={setMenu} />
          <Toolbar />
          <ZoomControls />
        </main>
        {menu && <ContextMenu position={menu} onClose={closeMenu} />}
      </div>
    </EditorContext>
  )
}
