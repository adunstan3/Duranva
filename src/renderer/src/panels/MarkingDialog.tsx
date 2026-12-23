import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useEditor } from '../editor/useEditor'
import { checkConnection } from '../editor/connection'
import { changePreferences, usePreferences } from '../editor/preferences'
import { customColour, isSameText, markingOf, markingsInOrder, providedMarking, withCustom } from '../scene/marking'
import { isUnavailable, readableOn } from '../scene/settings'
import { Dialog } from './Dialog'

export function MarkingDialog() {
  const { editor, state } = useEditor()
  const { elements, settings } = state.scene
  const { classifications } = usePreferences()
  useEffect(() => void checkConnection(), [])
  const section = elements[state.markingRequest?.section ?? '']
  const marking = section ? markingOf(section, settings) : settings.marking
  const offered = markingsInOrder(marking ? withCustom(classifications, marking) : classifications)
  // The menu only leads here for one that isn't in it.
  const [choice, setChoice] = useState(marking && (state.markingRequest ? 'custom' : offered.find((m) => isSameText(m, marking))!.text))
  const [text, setText] = useState('')
  const [colour, setColour] = useState(customColour)
  const input = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  const type = ({ value, selectionStart }: HTMLInputElement) => {
    caret.current = selectionStart
    setText(value.toUpperCase())
  }
  // Changing what was typed would otherwise send the cursor to the end.
  useLayoutEffect(() => {
    if (caret.current !== null) input.current?.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [text])
  const close = () => editor.openDialog(null)
  const isCustom = choice === 'custom'
  const typed = { text: text.trim(), colour }
  const isRefused = isCustom && isUnavailable(providedMarking(text) ?? typed)

  const save = () => {
    const chosen = isCustom ? (providedMarking(text) ?? typed) : offered.find((m) => m.text === choice)
    close()
    if (section && choice === 'match') editor.matchMarking(section.id)
    if (!chosen) return
    // Kept for other drawings too.
    if (isCustom) changePreferences({ classifications: withCustom(classifications, chosen) })
    editor.chooseMarking(chosen, section?.id ?? null)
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
          <button type="button" className="primary" disabled={!choice || (isCustom && !text.trim()) || isRefused} onClick={save}>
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
        {section && option('match', 'Match overall document')}
        {offered.map((m) => option(m.text, m.text, m.colour, isUnavailable(m)))}
        {option('custom', 'Something else')}
      </div>
      {isCustom && (
        <div className="custom-marking">
          <input ref={input} type="text" autoFocus aria-label="Marking" placeholder="For example, COMPANY PROPRIETARY" maxLength={200} value={text} onChange={(event) => type(event.target)} />
          <input type="color" aria-label="Marking colour" value={colour} onChange={(event) => setColour(event.target.value.toUpperCase())} />
        </div>
      )}
      {isCustom && <p className="hint">{isRefused ? `${text.trim()} can't be chosen.` : "It's kept in the menu for your other drawings. Drag it there to change how high it is."}</p>}
    </Dialog>
  )
}
