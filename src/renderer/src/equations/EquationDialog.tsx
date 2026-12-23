import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../editor/useEditor'
import { Dialog } from '../panels/Dialog'
import { scaledOutline } from '../scene/outline'
import type { SceneElement } from '../scene/model'
import type { TypesetEquation } from './typeset'

type Typeset = (equation: string) => TypesetEquation

/** The bar is where the cursor goes, or whatever was selected. */
const pieces: { label: string; name: string; code: string }[] = [
  { label: 'a⁄b', name: 'Fraction', code: '\\frac{|}{}' },
  { label: 'xⁿ', name: 'Power', code: '^{|}' },
  { label: 'xₙ', name: 'Subscript', code: '_{|}' },
  { label: '√', name: 'Square root', code: '\\sqrt{|}' },
  { label: '( )', name: 'Brackets that grow', code: '\\left( | \\right)' },
  { label: 'Σ', name: 'Sum', code: '\\sum_{|}^{} ' },
  { label: '∫', name: 'Integral', code: '\\int_{|}^{} ' },
  { label: '[⋮]', name: 'Matrix', code: '\\begin{bmatrix} | & b \\\\ c & d \\end{bmatrix}' },
  { label: 'log', name: 'Logarithm', code: '\\log_{10}\\left( | \\right)' },
  { label: 'abc', name: 'Words', code: '\\text{|}' },
  ...Object.entries({
    '×': 'times',
    '·': 'cdot',
    '±': 'pm',
    '≈': 'approx',
    '≤': 'leq',
    '≥': 'geq',
    '≠': 'neq',
    '∞': 'infty',
    '∂': 'partial',
    '°': 'circ',
    α: 'alpha',
    β: 'beta',
    γ: 'gamma',
    θ: 'theta',
    λ: 'lambda',
    μ: 'mu',
    π: 'pi',
    σ: 'sigma',
    φ: 'phi',
    ω: 'omega',
    Δ: 'Delta',
    Ω: 'Omega'
  }).map(([label, name]) => ({ label, name: name[0]!.toUpperCase() + name.slice(1), code: name === 'circ' ? '^\\circ' : `\\${name} ` }))
]

const attempt = (typeset: Typeset | null, equation: string): { drawing: TypesetEquation | null; problem: string } => {
  if (!typeset || !equation.trim()) return { drawing: null, problem: '' }
  try {
    return { drawing: typeset(equation), problem: '' }
  } catch (error) {
    return { drawing: null, problem: error instanceof Error ? error.message : String(error) }
  }
}

/** Writes an equation in LaTeX, with buttons for those who don't know it. */
export function EquationDialog({ element }: { element: SceneElement | null }) {
  const { editor } = useEditor()
  const [equation, setEquation] = useState(element?.equation ?? '')
  const [typeset, setTypeset] = useState<Typeset | null>(null)
  const [loadProblem, setLoadProblem] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const { drawing, problem } = attempt(typeset, equation)
  const close = () => editor.openDialog(null)

  // The fonts are big, so they're only read when someone needs them.
  useEffect(() => {
    import('./typeset').then(
      (loaded) => setTypeset(() => loaded.typeset),
      () => setLoadProblem("Equations couldn't be loaded. Restart Duranva and try again.")
    )
    field.current!.focus()
    field.current!.select()
  }, [])

  const insert = (code: string) => {
    const input = field.current!
    const chosen = equation.slice(input.selectionStart, input.selectionEnd)
    const [before, after = ''] = code.split('|') as [string, string?]
    const start = input.selectionStart
    input.focus()
    // Through the browser, so that Ctrl+Z works in the field.
    document.execCommand('insertText', false, before + chosen + after)
    const cursor = start + before.length + chosen.length
    input.setSelectionRange(cursor, cursor)
  }

  const save = () => {
    if (!drawing) return
    const before = element ? attempt(typeset, element.equation).drawing : null
    editor.setEquation(element?.id ?? null, equation.trim(), drawing, before)
    close()
  }

  return (
    <Dialog
      title="Equation"
      onClose={close}
      wide
      footer={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!drawing} onClick={save}>
            {element ? 'Done' : 'Add'}
          </button>
        </>
      }
    >
      <p className="hint">Use the buttons, or type LaTeX. For example, P_r = \frac{'{P_t G^2}{R^4}'}</p>
      <div className="equation-pieces" role="toolbar" aria-label="Parts of an equation" onMouseDown={(event) => event.preventDefault()}>
        {pieces.map(({ label, name, code }) => (
          <button key={name} type="button" aria-label={name} title={name} onClick={() => insert(code)}>
            {label}
          </button>
        ))}
      </div>
      <textarea
        ref={field}
        className="equation-field"
        aria-label="Equation in LaTeX"
        rows={3}
        maxLength={2000}
        spellCheck={false}
        value={equation}
        onChange={(event) => setEquation(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey) return
          event.preventDefault()
          save()
        }}
      />
      <div className="equation-preview">
        {drawing ? (
          <svg role="img" aria-label="Preview" viewBox={`0 0 ${drawing.width} ${drawing.height}`} style={{ width: drawing.width * 32, height: drawing.height * 32 }}>
            <path d={scaledOutline({ outline: drawing.outline, x: 0, y: 0, width: drawing.width, height: drawing.height })} />
          </svg>
        ) : (
          <p role="status">{loadProblem || problem || 'Your equation appears here.'}</p>
        )}
      </div>
    </Dialog>
  )
}
