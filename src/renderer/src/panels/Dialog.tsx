import { useEffect, useId, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  /** Buttons along the bottom. */
  footer?: ReactNode
  wide?: boolean
}

export function Dialog({ title, onClose, children, footer, wide }: Props) {
  const root = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => root.current!.showModal(), [])
  return (
    <dialog ref={root} className={wide ? 'dialog wide' : 'dialog'} aria-labelledby={id} onClose={onClose}>
      <h2 id={id}>{title}</h2>
      <div className="dialog-body">{children}</div>
      <footer>{footer ?? <button type="button" onClick={onClose}>Close</button>}</footer>
    </dialog>
  )
}
