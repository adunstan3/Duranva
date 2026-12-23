import { useCallback, useState } from 'react'
import { useEditor } from '../editor/useEditor'
import { isSameMarking, markingOf } from '../scene/marking'
import type { ElementId } from '../scene/model'
import { isUnavailable, markings, readableOn, type Marking } from '../scene/settings'
import { MenuAt, type MenuPosition } from './ContextMenu'

/** Changes the classification of a section or, without one, of the drawing. */
export function MarkingMenu({ position, section = null, onClose }: { position: MenuPosition; section?: ElementId | null; onClose: () => void }) {
  const { editor, state } = useEditor()
  const { elements, settings } = state.scene
  const marked = section ? elements[section] : undefined
  const marking = marked ? markingOf(marked, settings) : settings.marking
  const isCurrent = (m: Marking) => isSameMarking(m, marking)
  const isCustom = marking !== null && !markings.some(isCurrent)
  const choose = (action: () => void) => () => {
    onClose()
    action()
  }
  return (
    <MenuAt position={position} height={(markings.length + 1) * 32 + 21} onClose={onClose}>
      <div role="group" aria-label={marked ? `Classification of ${marked.name}` : 'Classification'}>
        {markings.map((m) => (
          <button key={m.text} type="button" role="menuitemradio" aria-checked={isCurrent(m)} disabled={isUnavailable(m)} onClick={choose(() => editor.chooseMarking(m, section))}>
            <span className="tick" aria-hidden="true">{isCurrent(m) ? '✓' : ''}</span>
            <span className="marking-sample" style={{ background: m.colour, color: readableOn(m.colour) }}>
              {m.text}
            </span>
          </button>
        ))}
      </div>
      <div role="group">
        <button type="button" role="menuitemradio" aria-checked={isCustom} onClick={choose(() => editor.openMarking(section))}>
          <span className="tick" aria-hidden="true">{isCustom ? '✓' : ''}</span>
          <span className="other-marking">Something else</span>
        </button>
      </div>
    </MenuAt>
  )
}

/** The classification, along the top or bottom of the canvas. Right-clicking it offers the others, where it can be changed. */
export function MarkingStrip({ canChange = false }: { canChange?: boolean }) {
  const { marking } = useEditor().state.scene.settings
  const [menu, setMenu] = useState<MenuPosition | null>(null)
  const close = useCallback(() => setMenu(null), [])
  return (
    marking && (
      <>
        <div
          className="marking-strip"
          title={canChange ? `${marking.text}. Right-click to change.` : marking.text}
          style={{ background: marking.colour, color: readableOn(marking.colour) }}
          onContextMenu={(event) => {
            event.preventDefault()
            if (canChange) setMenu({ x: event.clientX, y: event.clientY })
          }}
        >
          {marking.text}
        </div>
        {menu && <MarkingMenu position={menu} onClose={close} />}
      </>
    )
  )
}
