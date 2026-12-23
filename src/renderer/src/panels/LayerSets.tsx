import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { changePreferences, usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'
import { Icon } from './LayerIcon'
import { LiveInput } from './properties/LiveInput'

/** Room for the title and one set, and for a few layers above. */
const smallest = 90
const roomAbove = 120

/** Named sets of objects that can be shown or hidden together, wherever they are in the drawing. They stay in view below the layers. */
export function LayerSets() {
  const { editor, state } = useEditor()
  const { scene, selection } = state
  const { layerSets } = scene.settings
  const { layerSetsHeight } = usePreferences()
  const root = useRef<HTMLElement>(null)
  const drag = useRef<{ y: number; height: number } | null>(null)
  const [dragged, setDragged] = useState<number | null>(null)
  const height = dragged ?? layerSetsHeight

  const within = (wanted: number) => Math.round(Math.max(smallest, Math.min(wanted, root.current!.parentElement!.clientHeight - roomAbove)))
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { y: event.clientY, height: root.current!.offsetHeight }
  }
  const onPointerMove = (event: PointerEvent) => {
    if (drag.current) setDragged(within(drag.current.height + drag.current.y - event.clientY))
  }
  const endDrag = () => {
    if (dragged !== null) changePreferences({ layerSetsHeight: dragged })
    drag.current = null
    setDragged(null)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowUp' ? 20 : event.key === 'ArrowDown' ? -20 : 0
    if (!step) return
    event.preventDefault()
    changePreferences({ layerSetsHeight: within(root.current!.offsetHeight + step) })
  }

  return (
    <section
      ref={root}
      className="layer-sets"
      aria-label="Layer sets"
      // Until its edge is dragged, it's as tall as what's in it, up to a part of the panel.
      style={height === null ? { maxHeight: '40%' } : { height, minHeight: smallest, maxHeight: `calc(100% - ${roomAbove}px)` }}
    >
      <div
        className="layer-sets-edge"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Height of the layer sets"
        aria-valuenow={height ?? undefined}
        tabIndex={0}
        title="Drag to give the layer sets more or less room. Double-click to undo that."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        onDoubleClick={() => changePreferences({ layerSetsHeight: null })}
      />
      <div className="layer-sets-list">
        <h3>Layer sets</h3>
        {layerSets.map(({ id, name, hidden }) => {
          const count = scene.order.filter((e) => scene.elements[e]!.layerSet === id).length
          const isMember = selection.length > 0 && selection.every((e) => scene.elements[e]?.layerSet === id)
          return (
            <div key={id} className={hidden ? 'layer-set dimmed' : 'layer-set'}>
              <button
                type="button"
                className={hidden ? 'small flag on' : 'small flag'}
                aria-label={`${hidden ? 'Show' : 'Hide'} set ${name}`}
                title={hidden ? 'Show' : 'Hide'}
                onClick={() => editor.changeLayerSet(id, { hidden: !hidden })}
              >
                <Icon name={hidden ? 'hidden' : 'visible'} />
              </button>
              <LiveInput type="text" aria-label="Set name" maxLength={100} value={name} onCommit={(text) => text.trim() && editor.changeLayerSet(id, { name: text.trim() })} />
              <button type="button" title={`Select what's in this set (${count})`} disabled={count === 0 || hidden} onClick={() => editor.selectLayerSet(id)}>
                {count}
              </button>
              <button
                type="button"
                aria-label={`${isMember ? 'Take selection out of' : 'Put selection in'} ${name}`}
                title={isMember ? 'Take the selection out of this set' : 'Put the selection in this set'}
                disabled={selection.length === 0}
                onClick={() => editor.putInLayerSet(isMember ? null : id)}
              >
                {isMember ? '−' : '+'}
              </button>
              <button type="button" aria-label={`Remove set ${name}`} title="Remove this set. Its objects stay." onClick={() => editor.removeLayerSet(id)}>
                ×
              </button>
            </div>
          )
        })}
        {layerSets.length === 0 && <p className="hint">Show or hide groups of objects together, such as friendly, threat and terrain.</p>}
        <button type="button" className="wide-button" onClick={() => editor.addLayerSet()}>
          {selection.length > 0 ? 'New set from selection' : 'New set'}
        </button>
      </div>
    </section>
  )
}
