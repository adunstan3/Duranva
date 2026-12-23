import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string
  /** Called for every movement, to show the result. */
  onPreview?: (value: string) => void
  /** Called once when the user settles on a value. */
  onCommit: (value: string) => void
}

/** An input that previews while it's being dragged or typed in, and makes one undoable change. */
export function LiveInput({ value, onPreview, onCommit, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const latest = useRef(onCommit)
  useEffect(() => {
    latest.current = onCommit
  })

  // React's onChange is really the "input" event. The browser's own "change" fires once, at the end.
  useEffect(() => {
    const element = input.current!
    const commit = () => {
      setDraft(null)
      latest.current(element.value)
    }
    element.addEventListener('change', commit)
    return () => element.removeEventListener('change', commit)
  }, [])

  return (
    <input
      {...props}
      ref={input}
      value={draft ?? value}
      data-typing={draft !== null || undefined}
      onChange={(event) => {
        setDraft(event.target.value)
        onPreview?.(event.target.value)
      }}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  )
}
