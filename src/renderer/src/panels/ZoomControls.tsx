import { changePreferences, usePreferences } from '../editor/preferences'
import { keysHint } from '../editor/commands'
import { useEditor } from '../editor/useEditor'

export function ZoomControls() {
  const { editor, state } = useEditor()
  const { showRulers, map } = usePreferences()
  const keepFocus = (event: React.MouseEvent) => event.preventDefault()
  return (
    <div className="zoom floating" role="group" aria-label="Zoom" onMouseDown={keepFocus}>
      <button type="button" aria-label="Zoom out" title={'Zoom out' + keysHint('Zoom out')} onClick={() => editor.zoomBy(0.8)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
      </button>
      <button type="button" className="zoom-level" title={'Reset to 100%' + keysHint('Zoom to 100%')} onClick={() => editor.resetZoom()}>
        {Math.round(state.camera.zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" title={'Zoom in' + keysHint('Zoom in')} onClick={() => editor.zoomBy(1.25)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14M12 5v14" />
        </svg>
      </button>
      <button type="button" title={'Fit everything' + keysHint('Fit everything')} onClick={() => editor.zoomToFit()}>
        Fit
      </button>
      <button
        type="button"
        title={'Show or hide the rulers' + keysHint('Show or hide the rulers')}
        aria-pressed={showRulers}
        onClick={() => changePreferences({ showRulers: !showRulers })}
      >
        Rulers
      </button>
      <button
        type="button"
        title={'Show or hide the overview map' + keysHint('Show or hide the overview map')}
        aria-pressed={map}
        onClick={() => changePreferences({ map: !map })}
      >
        Map
      </button>
    </div>
  )
}
