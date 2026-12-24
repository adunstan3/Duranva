import { useMemo, useRef, useState } from 'react'
import type { ExportResult } from '../../../shared/api'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { addTikz } from '../tikz/add'
import { highlight } from '../tikz/highlight'
import { Dialog } from './Dialog'

interface Props {
  /** Empty for typing or pasting some. */
  code: string
  onClose: () => void
  onSave?: (code: string) => Promise<ExportResult>
  /** Makes sure there's a drawing to add to. */
  beforeAdding?: () => Promise<void>
  onAdded?: () => void
}

/** Shows TikZ code in colour, to copy, change or turn into shapes. */
export function TikzDialog({ code: first, onClose, onSave, beforeAdding, onAdded }: Props) {
  const { editor } = useEditor()
  const { session } = useSession()
  const isNew = first === ''
  const [code, setCode] = useState(first)
  const [isEditing, setEditing] = useState(isNew)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const pieces = useMemo(() => highlight(code), [code])

  const attempt = async (task: () => Promise<void> | void) => {
    setProblem(null)
    setMessage('')
    try {
      await task()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    }
  }
  const copy = () =>
    attempt(async () => {
      await navigator.clipboard.writeText(code)
      setMessage('Copied.')
    })
  const save = () =>
    attempt(async () => {
      const result = await onSave!(code)
      if (result.status === 'failed') setProblem(result.message)
      if (result.status === 'done') setMessage(result.path ? `Saved as ${result.path}` : 'Saved.')
    })
  const addShapes = () =>
    attempt(async () => {
      await beforeAdding?.()
      addTikz(editor, session, code)
      onClose()
      onAdded?.()
    })

  return (
    <Dialog
      title={isNew ? 'Add from TikZ code' : 'TikZ code'}
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose}>
            {isNew ? 'Cancel' : 'Close'}
          </button>
          {isEditing ? (
            <button type="button" className={isNew ? 'primary' : undefined} disabled={!code.trim()} onClick={() => void addShapes()}>
              Add as shapes
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditing(true)
                field.current!.focus()
              }}
            >
              Edit
            </button>
          )}
          {onSave && (
            <button type="button" onClick={() => void save()}>
              Save to file
            </button>
          )}
          {!isNew && (
            <button type="button" className="primary" onClick={() => void copy()}>
              Copy
            </button>
          )}
        </>
      }
    >
      <p className="hint">
        {isNew ? 'Paste a tikzpicture, or a whole document with some in it.' : isEditing ? 'Your changes are only in this code. “Add as shapes” puts them in the drawing, next to what’s there.' : 'Paste this into a LaTeX document.'}
      </p>
      <div className="code-view">
        <pre aria-hidden="true">
          {pieces.map(({ part, text }, i) => (part === 'plain' ? text : <span key={i} className={`code-${part}`}>{text}</span>))}
          {/* A last empty line only takes up room with something on it. */}
          {'\n '}
        </pre>
        <textarea ref={field} aria-label="Code" spellCheck={false} wrap="off" autoFocus={isNew} readOnly={!isEditing} value={code} onChange={(event) => setCode(event.target.value)} />
      </div>
      <p className="hint" role="status">
        {message}
      </p>
      {problem && <p role="alert">{problem}</p>}
    </Dialog>
  )
}
