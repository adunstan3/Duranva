import { useEffect, useRef, type ReactNode } from 'react'
import { shortcutOf, commandGroups, type Command } from '../editor/commands'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'

export interface MenuPosition {
  x: number
  y: number
}

const usualWidth = 230
const rowHeight = 32

interface MenuProps {
  position: MenuPosition
  /** Used to keep the menu inside the window. */
  height: number
  width?: number
  onClose: () => void
  children: ReactNode
}

/** A menu at the mouse that closes on Escape or a click elsewhere. */
export function MenuAt({ position, height, width = usualWidth, onClose, children }: MenuProps) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    root.current!.focus()
    const onPointerDown = (event: PointerEvent) => !root.current?.contains(event.target as Node) && onClose()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', onClose)
    }
  }, [onClose])

  return (
    <div
      ref={root}
      className="context-menu"
      role="menu"
      tabIndex={-1}
      style={{
        width,
        left: Math.min(position.x, window.innerWidth - width - 8),
        top: Math.max(8, Math.min(position.y, window.innerHeight - height - 8))
      }}
    >
      {children}
    </div>
  )
}

export function ContextMenu({ position, onClose }: { position: MenuPosition; onClose: () => void }) {
  const { editor } = useEditor()
  const { session } = useSession()
  const groups = commandGroups
    .map((group) => (group as readonly Command[]).filter((command) => command.isAvailable(editor)))
    .filter((group) => group.length > 0)
  const height = groups.flat().length * rowHeight + groups.length * 9 + 12

  return (
    <MenuAt position={position} height={height} onClose={onClose}>
      {groups.map((group) => (
        <div key={group[0]!.label} role="group">
          {group.map((command) => (
            <button
              key={command.label}
              type="button"
              role="menuitem"
              onClick={() => {
                onClose()
                command.run(editor, session)
              }}
            >
              {command.label}
              <kbd>{shortcutOf(command)}</kbd>
            </button>
          ))}
        </div>
      ))}
    </MenuAt>
  )
}
