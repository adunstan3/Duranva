import { useState, type DragEvent, type MouseEvent } from 'react'
import { useEditor } from '../editor/useEditor'
import type { ElementId, SceneElement } from '../scene/model'
import { childrenOf, isContainer, type DropPosition } from '../scene/tree'
import type { MenuPosition } from './ContextMenu'

const paths = {
  locked: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z',
  unlocked: 'M7 11V8a5 5 0 0 1 9.6-2M5 11h14v9H5z',
  visible: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  hidden: 'M3 3l18 18M10 5.2A10 10 0 0 1 22 12s-1 1.8-3 3.7M6 7C3.5 9 2 12 2 12s4 7 10 7c1.5 0 2.9-.4 4-1',
  open: 'M6 9l6 6 6-6',
  closed: 'M9 6l6 6-6 6'
}

const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
)

export function LayersPanel({ onMenu }: { onMenu: (position: MenuPosition) => void }) {
  const { editor, state } = useEditor()
  const { scene, selection } = state
  const [collapsed, setCollapsed] = useState<ReadonlySet<ElementId>>(new Set())
  const [renaming, setRenaming] = useState<ElementId | null>(null)
  const [dragging, setDragging] = useState<readonly ElementId[]>([])
  const [drop, setDrop] = useState<{ id: ElementId; position: DropPosition } | null>(null)

  function dropPosition(event: DragEvent, element: SceneElement): DropPosition {
    const { top, height } = event.currentTarget.getBoundingClientRect()
    const part = (event.clientY - top) / height
    if (isContainer(element.kind) && part > 0.25 && part < 0.75) return 'inside'
    return part < 0.5 ? 'above' : 'below'
  }

  function select(event: MouseEvent, id: ElementId): void {
    editor.setTool('select')
    if (event.shiftKey || event.ctrlKey) editor.toggleSelected(id)
    else editor.select([id])
  }

  // Front to back, so the top of the list is the top of the drawing.
  const rows = (parent: ElementId | null, depth: number) => (
    <ul role={depth ? 'group' : undefined}>
      {childrenOf(scene, parent)
        .reverse()
        .map((id) => row(scene.elements[id]!, depth))}
    </ul>
  )

  const row = (element: SceneElement, depth: number) => {
    const { id, kind, locked, hidden } = element
    const isOpen = !collapsed.has(id)
    const label = ((kind === 'text' || kind === 'arrow') && element.text.trim().split('\n')[0]) || element.name
    const dropClass = drop?.id === id ? ` drop-${drop.position}` : ''
    return (
      <li key={id}>
        <div
          className={`layer${selection.includes(id) ? ' selected' : ''}${hidden ? ' dimmed' : ''}${dropClass}`}
          style={{ paddingLeft: depth * 16 }}
          draggable={renaming !== id}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', label)
            setDragging(selection.includes(id) ? selection : [id])
          }}
          onDragOver={(event) => {
            if (dragging.length === 0) return
            event.preventDefault()
            const position = dropPosition(event, element)
            if (drop?.id !== id || drop.position !== position) setDrop({ id, position })
          }}
          onDrop={(event) => {
            event.preventDefault()
            if (dragging.length > 0) editor.moveInTree(dragging, id, dropPosition(event, element))
          }}
          onDragEnd={() => {
            setDragging([])
            setDrop(null)
          }}
          onContextMenu={(event) => {
            event.preventDefault()
            if (!selection.includes(id)) editor.select([id])
            onMenu({ x: event.clientX, y: event.clientY })
          }}
        >
          {isContainer(kind) ? (
            <button
              type="button"
              className="small"
              aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${label}`}
              aria-expanded={isOpen}
              onClick={() => {
                const next = new Set(collapsed)
                if (isOpen) next.add(id)
                else next.delete(id)
                setCollapsed(next)
              }}
            >
              <Icon name={isOpen ? 'open' : 'closed'} />
            </button>
          ) : (
            <span className="small" />
          )}
          {renaming === id ? (
            <input
              autoFocus
              aria-label="Layer name"
              defaultValue={element.name}
              onFocus={(event) => event.target.select()}
              onBlur={(event) => {
                editor.rename(id, event.target.value)
                setRenaming(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') event.currentTarget.value = element.name
                if (event.key === 'Escape' || event.key === 'Enter') event.currentTarget.blur()
              }}
            />
          ) : (
            <button
              type="button"
              className="layer-name"
              aria-pressed={selection.includes(id)}
              title={`${label} (double-click to rename)`}
              onClick={(event) => select(event, id)}
              onDoubleClick={() => setRenaming(id)}
            >
              {label}
            </button>
          )}
          <button
            type="button"
            className={`small flag${locked ? ' on' : ''}`}
            aria-label={`${locked ? 'Unlock' : 'Lock'} ${label}`}
            title={locked ? 'Unlock' : 'Lock'}
            onClick={() => editor.toggleFlag('locked', [id])}
          >
            <Icon name={locked ? 'locked' : 'unlocked'} />
          </button>
          <button
            type="button"
            className={`small flag${hidden ? ' on' : ''}`}
            aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`}
            title={hidden ? 'Show' : 'Hide'}
            onClick={() => editor.toggleFlag('hidden', [id])}
          >
            <Icon name={hidden ? 'hidden' : 'visible'} />
          </button>
        </div>
        {isContainer(kind) && isOpen && rows(id, depth + 1)}
      </li>
    )
  }

  return (
    <aside className="layers" aria-label="Layers">
      <h2>Layers</h2>
      {scene.order.length === 0 ? <p>Nothing on the canvas yet.</p> : rows(null, 0)}
    </aside>
  )
}
