import { useImport } from './useImport'
import { usePopover } from './usePopover'

/** Import on the home screen. In a drawing, it's in the File menu. */
export function ImportButton() {
  const { open, setOpen, root } = usePopover()
  const { guide, field } = useImport(() => setOpen(false))
  return (
    <div className="popover-root import" ref={root}>
      <button type="button" aria-expanded={open} title="Bring in drawings from Canva or PowerPoint" onClick={() => setOpen(!open)}>
        Import
      </button>
      {open && <div className="popover">{guide}</div>}
      {field}
    </div>
  )
}
