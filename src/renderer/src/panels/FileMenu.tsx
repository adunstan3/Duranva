import { useState } from 'react'
import { useSession } from '../document/useSession'
import { allCommands, shortcutOf } from '../editor/commands'
import { useEditor } from '../editor/useEditor'
import { useImport } from './useImport'
import { usePopover } from './usePopover'

const named = (label: string) => allCommands.find((command) => command.label === label)!

/** Saving, importing and exporting. */
export function FileMenu() {
  const { editor } = useEditor()
  const { session } = useSession()
  const { open, setOpen, root } = usePopover()
  const [showsImport, setShowsImport] = useState(false)
  const { guide, field } = useImport(() => setOpen(false))

  const item = (label: string, commandLabel = label) => {
    const command = named(commandLabel)
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(false)
          command.run(editor, session)
        }}
      >
        <span>{label}</span>
        {shortcutOf(command) && <kbd>{shortcutOf(command)}</kbd>}
      </button>
    )
  }

  return (
    <div className="popover-root import" ref={root}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setShowsImport(false)
          setOpen(!open)
        }}
      >
        File
      </button>
      {open && (
        <div className="popover tools-menu" role="dialog" aria-label="File">
          {item('Home', 'Go to your files')}
          {item('Save')}
          {item('Save as…')}
          <button type="button" aria-expanded={showsImport} onClick={() => setShowsImport(!showsImport)}>
            <span>Import</span>
            <span aria-hidden="true">{showsImport ? '▾' : '▸'}</span>
          </button>
          {showsImport && guide}
          {item('Export or print…')}
        </div>
      )}
      {field}
    </div>
  )
}
