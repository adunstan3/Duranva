import { useState } from 'react'
import { useEditor } from '../editor/useEditor'
import { isUnavailable, markings, readableOn } from '../scene/settings'
import { Dialog } from './Dialog'

export function MarkingDialog() {
  const { editor, state } = useEditor()
  const { marking } = state.scene.settings
  const isStandard = !marking || markings.some((m) => m.text === marking.text && m.colour === marking.colour)
  const [choice, setChoice] = useState(marking ? (isStandard ? marking.text : 'custom') : null)
  const [text, setText] = useState(marking?.text ?? '')
  const [colour, setColour] = useState(marking?.colour ?? '#084A79')
  const close = () => editor.openDialog(null)
  const isCustom = choice === 'custom'

  const save = () => {
    const chosen = isCustom ? { text: text.trim(), colour } : markings.find((m) => m.text === choice)
    if (chosen) editor.changeSettings({ marking: chosen })
    close()
  }

  const option = (value: string, label: string, background?: string, disabled = false) => (
    <label key={value}>
      <input type="radio" name="marking" checked={choice === value} disabled={disabled} onChange={() => setChoice(value)} />
      {background ? (
        <span className="marking-sample" style={{ background, color: readableOn(background) }}>
          {label}
        </span>
      ) : (
        label
      )}
    </label>
  )

  return (
    <Dialog
      title="Classification"
      onClose={close}
      footer={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!choice || (isCustom && !text.trim())} onClick={save}>
            Apply
          </button>
        </>
      }
    >
      <p>Shown at the top and bottom of the canvas, and of every section, export and printout of this drawing.</p>
      {!marking && <p>This drawing has no classification yet. Choose one.</p>}
      <div className="choices">
        {markings.map((m) => option(m.text, m.text, m.colour, isUnavailable(m)))}
        {option('custom', 'Something else')}
      </div>
      {isCustom && (
        <div className="custom-marking">
          <input type="text" aria-label="Marking" placeholder="For example, COMPANY PROPRIETARY" maxLength={200} value={text} onChange={(event) => setText(event.target.value)} />
          <input type="color" aria-label="Marking colour" value={colour} onChange={(event) => setColour(event.target.value.toUpperCase())} />
        </div>
      )}
    </Dialog>
  )
}
