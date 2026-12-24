import { shortcutOf, toolCommands } from '../editor/commands'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { usePopover } from './usePopover'

/** Things that act on the whole drawing. */
export function ToolsMenu() {
  const { editor } = useEditor()
  const { session } = useSession()
  const { open, setOpen, root } = usePopover()
  return (
    <div className="popover-root" ref={root}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Tools
      </button>
      {open && (
        <div className="popover tools-menu" role="menu" aria-label="Tools">
          {toolCommands.filter(({ label }) => label !== 'AI agents' || window.duranva.agents).map((command) => (
            <button
              key={command.label}
              type="button"
              role="menuitem"
              disabled={!command.isAvailable(editor)}
              onClick={() => {
                setOpen(false)
                command.run(editor, session)
              }}
            >
              <span>{command.label}</span>
              {shortcutOf(command) && <kbd>{shortcutOf(command)}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
