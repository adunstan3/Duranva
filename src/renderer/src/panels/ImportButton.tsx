import { useRef } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { importFiles, importTypes } from '../import/importFiles'
import { usePopover } from './usePopover'

/** Waits until a new drawing's canvas is on the screen, so the view can move to what's added. */
const nextFrame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))

export function ImportButton() {
  const { editor } = useEditor()
  const { session, state } = useSession()
  const { open, setOpen, root } = usePopover()
  const picker = useRef<HTMLInputElement>(null)

  async function add(files: readonly File[]): Promise<void> {
    setOpen(false)
    if (files.length === 0) return
    if (!state.location) {
      await session.createNew()
      await nextFrame()
    }
    await importFiles(session, editor, files)
  }

  return (
    <div className="popover-root import" ref={root}>
      <button type="button" aria-expanded={open} title="Bring in drawings from Canva or PowerPoint" onClick={() => setOpen(!open)}>
        Import
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label="Import">
          <b>From Canva</b>
          <ol>
            <li>Open the design and choose Share, then Download.</li>
            <li>Pick PPTX to keep text and shapes editable, or SVG for an exact picture.</li>
            <li>Choose the file here. Several at once, or a ZIP from Canva, also work.</li>
          </ol>
          <p>PowerPoint files work the same way. To edit an SVG picture, right-click it and choose Turn into shapes.</p>
          <button type="button" className="primary" onClick={() => picker.current!.click()}>
            Choose files…
          </button>
        </div>
      )}
      <input
        ref={picker}
        type="file"
        aria-label="Files to import"
        accept={importTypes}
        multiple
        hidden
        onChange={(event) => {
          const files = [...event.target.files!]
          event.target.value = ''
          add(files).catch(session.report)
        }}
      />
    </div>
  )
}
