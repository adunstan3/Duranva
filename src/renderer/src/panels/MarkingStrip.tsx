import { useCallback, useState } from 'react'
import { useEditor } from '../editor/useEditor'
import { isUnavailable, markings, readableOn } from '../scene/settings'
import { MenuAt, type MenuPosition } from './ContextMenu'

/** Changes the classification straight away. */
function MarkingMenu({ position, onClose }: { position: MenuPosition; onClose: () => void }) {
  const { editor, state } = useEditor()
  const { marking } = state.scene.settings
  const isCurrent = (m: (typeof markings)[number]) => m.text === marking?.text && m.colour === marking.colour
  const isCustom = marking !== null && !markings.some(isCurrent)
  const choose = (action: () => void) => () => {
    onClose()
    action()
  }
  return (
    <MenuAt position={position} height={(markings.length + 1) * 32 + 21} onClose={onClose}>
      <div role="group" aria-label="Classification">
        {markings.map((m) => (
          <button key={m.text} type="button" role="menuitemradio" aria-checked={isCurrent(m)} disabled={isUnavailable(m)} onClick={choose(() => editor.changeSettings({ marking: m }))}>
            <span className="tick" aria-hidden="true">{isCurrent(m) ? '✓' : ''}</span>
            <span className="marking-sample" style={{ background: m.colour, color: readableOn(m.colour) }}>
              {m.text}
            </span>
          </button>
        ))}
      </div>
      <div role="group">
        <button type="button" role="menuitemradio" aria-checked={isCustom} onClick={choose(() => editor.openDialog('marking'))}>
          <span className="tick" aria-hidden="true">{isCustom ? '✓' : ''}</span>
          <span className="other-marking">Something else…</span>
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
