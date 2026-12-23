import { useRef } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { importFiles, importTypes } from '../import/importFiles'

/** Waits until a new drawing's canvas is on the screen, so the view can move to what's added. */
const nextFrame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))

/** The explanation of what can be imported, and the field for choosing files, which has to stay on the page. */
export function useImport(close: () => void) {
  const { editor } = useEditor()
  const { session, state } = useSession()
  const picker = useRef<HTMLInputElement>(null)

  async function add(files: readonly File[]): Promise<void> {
    close()
    if (files.length === 0) return
    if (!state.location) {
      await session.createNew()
      await nextFrame()
    }
    await importFiles(session, editor, files)
  }

  const guide = (
    <section className="import-guide" aria-label="Import">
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
    </section>
  )
  const field = (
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
  )
  return { guide, field }
}
