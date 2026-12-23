import { useState } from 'react'
import { useEditor } from '../editor/useEditor'
import { markingOf } from '../scene/marking'
import { isUnavailable, markings, readableOn } from '../scene/settings'
import { Dialog } from './Dialog'

export function MarkingDialog() {
  const { editor, state } = useEditor()
  const { elements, settings } = state.scene
  const section = elements[state.markingRequest?.section ?? '']
  const marking = section ? markingOf(section, settings) : settings.marking
  const isStandard = !marking || markings.some((m) => m.text === marking.text && m.colour === marking.colour)
  const [choice, setChoice] = useState(marking ? (isStandard ? marking.text : 'custom') : null)
  const [text, setText] = useState(marking?.text ?? '')
  const [colour, setColour] = useState(marking?.colour ?? '#084A79')
  const close = () => editor.openDialog(null)
  const isCustom = choice === 'custom'

  const save = () => {
    const chosen = isCustom ? { text: text.trim(), colour } : markings.find((m) => m.text === choice)
    close()
    if (chosen) editor.chooseMarking(chosen, section?.id ?? null)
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
      title={section ? `Classification of ${section.name}` : 'Classification'}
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
      <p>
        {section
          ? 'Shown at the top and bottom of this section, also when it is exported or printed.'
          : 'Shown at the top and bottom of the canvas, and of every export, printout and section that has no classification of its own.'}
      </p>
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
