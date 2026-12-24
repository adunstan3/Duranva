import { useRef, useState } from 'react'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { importFiles, importTypes } from '../import/importFiles'
import { TikzDialog } from './TikzDialog'

/** Waits until a new drawing's canvas is on the screen, so the view can move to what's added. */
const nextFrame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))

/** The explanation of what can be imported, and the field for choosing files, which has to stay on the page. */
export function useImport(close: () => void) {
  const { editor } = useEditor()
  const { session, state } = useSession()
  const picker = useRef<HTMLInputElement>(null)
  const [isPasting, setPasting] = useState(false)

  /** Something has to be open to add to. */
  async function prepare(): Promise<void> {
    if (state.location) return
    await session.createNew()
    await nextFrame()
  }

  async function add(files: readonly File[]): Promise<void> {
    close()
    if (files.length === 0) return
    await prepare()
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
        Choose files
      </button>
      <b>From LaTeX</b>
      <p>Choose a .tex file with TikZ pictures, or paste the code. The parts turn into shapes you can edit.</p>
      <button
        type="button"
        onClick={() => {
          close()
          setPasting(true)
        }}
      >
        Paste TikZ code
      </button>
    </section>
  )
  const field = (
    <>
    {isPasting && <TikzDialog code="" onClose={() => setPasting(false)} beforeAdding={prepare} />}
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
    </>
  )
  return { guide, field }
}
