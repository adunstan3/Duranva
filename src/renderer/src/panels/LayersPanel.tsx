import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react'
import { useEditor } from '../editor/useEditor'
import type { ElementId, SceneElement } from '../scene/model'
import { ancestorsOf, childrenOf, isContainer, isHidden, type DropPosition } from '../scene/tree'
import { Icon } from './LayerIcon'
import { LayerSets } from './LayerSets'
import type { MenuPosition } from './ContextMenu'

/** Stands for everything outside the sections in the list of what's collapsed. */
const outside = ''

export function LayersPanel({ onMenu }: { onMenu: (position: MenuPosition) => void }) {
  const { editor, state } = useEditor()
  const { scene, selection } = state
  const [collapsed, setCollapsed] = useState<ReadonlySet<ElementId>>(new Set())
  const list = useRef<HTMLDivElement>(null)

  // Whatever gets selected is unfolded and scrolled to. After that, it can be folded away again.
  const front = selection.at(-1)
  const selected = `${state.timesSelected} ${selection.join()}`
  const [revealed, setRevealed] = useState('')
  if (revealed !== selected) {
    setRevealed(selected)
    const around = selection.flatMap((id) => {
      const ancestors = ancestorsOf(scene, id)
      const top = scene.elements[ancestors.at(-1) ?? id]
      return top?.kind === 'section' ? ancestors : [...ancestors, outside]
    })
    if (around.some((id) => collapsed.has(id))) setCollapsed(new Set([...collapsed].filter((id) => !around.includes(id))))
  }
  useEffect(() => {
    if (front) list.current?.querySelector(`[data-layer="${CSS.escape(front)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selected, front])

  const [renaming, setRenaming] = useState<ElementId | null>(null)
  const [dragging, setDragging] = useState<readonly ElementId[]>([])
  const [drop, setDrop] = useState<{ id: ElementId; position: DropPosition } | null>(null)

  const isSection = (id: ElementId) => scene.elements[id]?.kind === 'section'
  /** Dragging sections changes the order of the pages, so they only go between each other. */
  const arePages = dragging.length > 0 && dragging.every(isSection)

  function dropPosition(event: DragEvent, element: SceneElement): DropPosition {
    const { top, height } = event.currentTarget.getBoundingClientRect()
    const part = (event.clientY - top) / height
    if (!arePages && isContainer(element.kind) && part > 0.25 && part < 0.75) return 'inside'
    return part < 0.5 ? 'above' : 'below'
  }

  function select(event: MouseEvent, id: ElementId): void {
    editor.setTool('select')
    if (event.shiftKey || event.ctrlKey) editor.toggleSelected(id)
    else editor.select([id])
  }

  /** Front to back, so the top of the list is the top of the drawing. Then the sections, in the order of the pages. */
  const rows = (parent: ElementId | null, depth: number) => {
    const inside = childrenOf(scene, parent)
    const [loose, sections] = [inside.filter((id) => !isSection(id)).reverse(), inside.filter(isSection)]
    const rowsOf = (ids: readonly ElementId[], at: number) => ids.map((id) => row(scene.elements[id]!, at))
    // Only worth a heading when there are sections to tell them apart from.
    const hasHeading = loose.length > 0 && sections.length > 0
    return (
      <ul role={depth ? 'group' : undefined}>
        {hasHeading ? looseRows(loose.length, () => rowsOf(loose, depth + 1)) : rowsOf(loose, depth)}
        {rowsOf(sections, depth)}
      </ul>
    )
  }

  const toggle = (id: ElementId) => {
    const next = new Set(collapsed)
    if (!next.delete(id)) next.add(id)
    setCollapsed(next)
  }

  const looseRows = (count: number, contents: () => ReactNode) => {
    const isOpen = !collapsed.has(outside)
    return (
      <li>
        <button type="button" className="layer loose-layers" aria-expanded={isOpen} onClick={() => toggle(outside)}>
          <span className="small">
            <Icon name={isOpen ? 'open' : 'closed'} />
          </span>
          Not in a section
          <span className="count">{count}</span>
        </button>
        {isOpen && <ul role="group">{contents()}</ul>}
      </li>
    )
  }

  const row = (element: SceneElement, depth: number) => {
    const { id, kind, locked, hidden } = element
    const isOpen = !collapsed.has(id)
    const label = ((kind === 'text' || kind === 'arrow' || kind === 'symbol') && element.text.trim().split('\n')[0]) || element.name
    const dropClass = drop?.id === id ? ` drop-${drop.position}` : ''
    return (
      <li key={id}>
        <div
          className={`layer${selection.includes(id) ? ' selected' : ''}${isHidden(scene, id) ? ' dimmed' : ''}${dropClass}`}
          data-layer={id}
          style={{ paddingLeft: depth * 16 }}
          draggable={renaming !== id}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', label)
            setDragging(selection.includes(id) ? selection : [id])
          }}
          onDragOver={(event) => {
            if (dragging.length === 0 || (arePages && !isSection(id))) return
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
              onClick={() => toggle(id)}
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
      <div ref={list} className="layer-list">{scene.order.length === 0 ? <p>Nothing on the canvas yet.</p> : rows(null, 0)}</div>
      <LayerSets />
    </aside>
  )
}
