import { useEffect, useMemo, useState } from 'react'
import { encodeDrawing } from '../document/drva'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { Dialog } from '../panels/Dialog'
import { latestPicture, packReport } from './report'

/** Saves a description, the log and whatever else the user agrees to in one file. */
export function FeedbackDialog() {
  const { editor, state } = useEditor()
  const { session, state: document } = useSession()
  const [description, setDescription] = useState('')
  const [withPicture, setWithPicture] = useState(false)
  const [withDrawing, setWithDrawing] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const picture = latestPicture()
  const preview = useMemo(() => picture && URL.createObjectURL(new Blob([picture], { type: 'image/png' })), [picture])
  const close = () => editor.openDialog(null)

  // Waits a moment, because React may run this once too often while developing.
  useEffect(() => () => void (preview && setTimeout(() => URL.revokeObjectURL(preview), 60_000)), [preview])

  const save = async () => {
    setIsBusy(true)
    try {
      const data = packReport({
        description,
        ...(await window.duranva.getDiagnostics()),
        picture: withPicture ? picture : null,
        drawing: withDrawing ? encodeDrawing(state.scene) : null
      })
      // Swedish dates are written as 2026-12-31.
      const date = new Date().toLocaleDateString('sv')
      const result = await window.duranva.exportFiles('zip', [{ name: `Duranva feedback ${date}`, data }])
      if (result.status === 'failed') throw new Error(result.message)
      if (result.status === 'done') {
        close()
        session.tell('Report saved. Send the file to the Duranva developer.')
      }
    } catch (error) {
      session.report(error)
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <Dialog
      title="Report a problem"
      onClose={close}
      footer={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={isBusy} onClick={() => void save()}>
            Save report…
          </button>
        </>
      }
    >
      <p>This saves one file for you to send to the developer. Duranva sends nothing by itself.</p>
      <textarea
        className="feedback-text"
        aria-label="What happened"
        placeholder="What did you do, what happened, and what did you expect?"
        rows={5}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <label className="check">
        <input type="checkbox" disabled={!picture} checked={withPicture} onChange={(event) => setWithPicture(event.target.checked)} />
        Add this picture of the window
      </label>
      {preview && <img className={withPicture ? 'feedback-picture' : 'feedback-picture left-out'} src={preview} alt="The window as it was" />}
      {document.location && (
        <label className="check">
          <input type="checkbox" checked={withDrawing} onChange={(event) => setWithDrawing(event.target.checked)} />
          Add this drawing
        </label>
      )}
      <p className="hint">
        The report always has the version, details of this computer such as its Windows version and screen size, and a list
        of recent errors, which can mention file names. Leave out the picture and drawing if they show anything sensitive.
      </p>
    </Dialog>
  )
}
