import { changePreferences, usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'

export function ZoomControls() {
  const { editor, state } = useEditor()
  const { rulers, map } = usePreferences()
  const keepFocus = (event: React.MouseEvent) => event.preventDefault()
  return (
    <div className="zoom floating" role="group" aria-label="Zoom" onMouseDown={keepFocus}>
      <button type="button" aria-label="Zoom out" title="Zoom out (Ctrl+-)" onClick={() => editor.zoomBy(0.8)}>
        −
      </button>
      <button type="button" className="zoom-level" title="Reset to 100% (Ctrl+0)" onClick={() => editor.resetZoom()}>
        {Math.round(state.camera.zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" title="Zoom in (Ctrl+=)" onClick={() => editor.zoomBy(1.25)}>
        +
      </button>
      <button type="button" title="Fit everything (Shift+1)" onClick={() => editor.zoomToFit()}>
        Fit
      </button>
      <button
        type="button"
        title="Show or hide the rulers (Shift+R)"
        aria-pressed={rulers}
        onClick={() => changePreferences({ rulers: !rulers })}
      >
        Rulers
      </button>
      <button
        type="button"
        title="Show or hide the overview map (Shift+M)"
        aria-pressed={map}
        onClick={() => changePreferences({ map: !map })}
      >
        Map
      </button>
    </div>
  )
}
