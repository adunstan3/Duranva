import { shortcutOf, viewCommands } from '../editor/commands'
import { useSession } from '../document/useSession'
import { usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'
import { usePopover } from './usePopover'

/** What shows around the drawing, and other ways to look at it. */
export function ViewMenu() {
  const { editor } = useEditor()
  const { session } = useSession()
  const preferences = usePreferences()
  const { open, setOpen, root } = usePopover()
  return (
    <div className="popover-root" ref={root}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        View
      </button>
      {open && (
        <div className="popover tools-menu" role="menu" aria-label="View">
          {viewCommands.map(({ name, isOn, command }) => {
            const checked = isOn?.(preferences)
            return (
              <button
                key={command.label}
                type="button"
                role={isOn ? 'menuitemcheckbox' : 'menuitem'}
                aria-checked={checked}
                onClick={() => {
                  setOpen(false)
                  command.run(editor, session)
                }}
              >
                <span className="tick" aria-hidden="true">{checked ? '✓' : ''}</span>
                <span>{typeof name === 'string' ? name : name(preferences)}</span>
                {shortcutOf(command) && <kbd>{shortcutOf(command)}</kbd>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
