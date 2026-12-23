import { useEditor } from '../editor/useEditor'
import { readableOn } from '../scene/settings'

/** The classification, along the top or bottom of the canvas. */
export function MarkingStrip() {
  const { marking } = useEditor().state.scene.settings
  return (
    marking && (
      <div className="marking-strip" title={marking.text} style={{ background: marking.colour, color: readableOn(marking.colour) }}>
        {marking.text}
      </div>
    )
  )
}
