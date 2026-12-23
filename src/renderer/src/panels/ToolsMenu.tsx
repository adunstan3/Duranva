import { toolCommands } from '../editor/commands'
import { useEditor } from '../editor/useEditor'
import { usePopover } from './usePopover'

/** Things that act on the whole drawing. */
export function ToolsMenu() {
  const { editor } = useEditor()
  const { open, setOpen, root } = usePopover()
  return (
    <div className="popover-root" ref={root}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Tools
      </button>
      {open && (
        <div className="popover tools-menu" role="menu" aria-label="Tools">
          {toolCommands.map((command) => (
            <button
              key={command.label}
              type="button"
              role="menuitem"
              disabled={!command.isAvailable(editor)}
              onClick={() => {
                setOpen(false)
                command.run(editor)
              }}
            >
              <span>{command.label}</span>
              {command.shortcut && <kbd>{command.shortcut}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
