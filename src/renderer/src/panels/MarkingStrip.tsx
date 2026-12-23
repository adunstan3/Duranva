import { useCallback, useEffect, useState, type DragEvent, type KeyboardEvent } from 'react'
import { checkConnection } from '../editor/connection'
import { changePreferences, usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'
import { isSameText, markingOf, markingsInOrder, moveCustom, providedMarking, withCustom, type CustomMarking } from '../scene/marking'
import type { ElementId } from '../scene/model'
import { isUnavailable, readableOn, type Marking } from '../scene/settings'
import { MenuAt, type MenuPosition } from './ContextMenu'

const rowHeight = 32

/** What a section does until it gets a classification of its own. */
const matchLabel = 'Match overall document'

/** Changes the classification of a section or, without one, of the drawing. The user's own can be dragged to order them. */
export function MarkingMenu({ position, section = null, onClose }: { position: MenuPosition; section?: ElementId | null; onClose: () => void }) {
  const { editor, state } = useEditor()
  const { classifications } = usePreferences()
  useEffect(() => void checkConnection(), [])
  const [dragged, setDragged] = useState<Marking | null>(null)
  const [drop, setDrop] = useState<{ text: string; side: 'below' | 'above' } | null>(null)
  const { elements, settings } = state.scene
  const marked = section ? elements[section] : undefined
  const marking = marked ? markingOf(marked, settings) : settings.marking
  const isMatching = !!marked && !marked.marking
  // The current one can come from somebody else's drawing.
  const custom = marking ? withCustom(classifications, marking).map((m) => classifications.find((saved) => isSameText(saved, m)) ?? m) : classifications
  const offered = markingsInOrder(custom)
  const choose = (action: () => void) => () => {
    onClose()
    action()
  }
  const change = (next: readonly CustomMarking[]) => {
    changePreferences({ classifications: next })
    if (editor.checkMarkings()) onClose()
  }
  const sideOf = (event: DragEvent) => {
    const { top, height } = event.currentTarget.getBoundingClientRect()
    return event.clientY < top + height / 2 ? 'below' : 'above'
  }
  const move = (event: KeyboardEvent, m: Marking, at: number) => {
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    const target = offered[at + step]
    if (!event.altKey || !step) return
    event.preventDefault()
    event.stopPropagation()
    if (target) change(moveCustom(custom, m, target, step < 0 ? 'below' : 'above'))
  }

  const row = (m: Marking, at: number) => {
    const isCurrent = !isMatching && isSameText(m, marking)
    const isOwn = !providedMarking(m.text)
    const isSaved = classifications.some((saved) => isSameText(saved, m))
    const button = (
      <button
        type="button"
        role="menuitemradio"
        aria-checked={isCurrent}
        disabled={isUnavailable(m)}
        title={isOwn ? `${m.text}. Drag it, or press Alt and an arrow key, to change how high it is.` : undefined}
        onKeyDown={isOwn ? (event) => move(event, m, at) : undefined}
        onClick={choose(() => editor.chooseMarking(m, section))}
      >
        <span className="tick" aria-hidden="true">{isCurrent ? '✓' : ''}</span>
        <span className="marking-sample" style={{ background: m.colour, color: readableOn(m.colour) }}>
          {m.text}
        </span>
      </button>
    )
    return (
      <div
        key={m.text}
        className={`marking-row${drop?.text === m.text ? ` drop-${drop.side}` : ''}`}
        draggable={isOwn}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', m.text)
          setDragged(m)
        }}
        onDragOver={(event) => {
          if (!dragged) return
          event.preventDefault()
          const side = sideOf(event)
          if (drop?.text !== m.text || drop.side !== side) setDrop({ text: m.text, side })
        }}
        onDrop={(event) => {
          event.preventDefault()
          if (dragged) change(moveCustom(custom, dragged, m, sideOf(event)))
        }}
        onDragEnd={() => {
          setDragged(null)
          setDrop(null)
        }}
      >
        {button}
        {isOwn && isSaved && (
          <button
            type="button"
            role="menuitem"
            className="remove-marking"
            aria-label={`Remove ${m.text} from the menu`}
            title="Remove from the menu. Drawings that use it keep it."
            onClick={() => change(classifications.filter((saved) => !isSameText(saved, m)))}
          >
            ×
          </button>
        )}
      </div>
    )
  }

  return (
    <MenuAt position={position} width={300} height={(offered.length + (marked ? 2 : 1)) * rowHeight + 30} onClose={onClose}>
      {marked && (
        <div role="group">
          <button type="button" role="menuitemradio" aria-checked={isMatching} title="Changes along with the classification of the document." onClick={choose(() => editor.matchMarking(marked.id))}>
            <span className="tick" aria-hidden="true">{isMatching ? '✓' : ''}</span>
            <span className="other-marking">{matchLabel}</span>
          </button>
        </div>
      )}
      <div role="group" aria-label={marked ? `Classification of ${marked.name}` : 'Classification'}>
        {offered.map(row)}
      </div>
      <div role="group">
        <button type="button" role="menuitemradio" aria-checked={false} onClick={choose(() => editor.openMarking(section))}>
          <span className="tick" aria-hidden="true" />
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
