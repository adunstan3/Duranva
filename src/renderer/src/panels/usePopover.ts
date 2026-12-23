import { useEffect, useRef, useState } from 'react'

/** A menu under a button that closes on Escape or a click elsewhere. */
export function usePopover() {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element
      if (!root.current?.contains(target) && !target.closest('.colour-picker')) setOpen(false)
    }
    // Caught early, so that Escape closes this menu instead of clearing the selection.
    const onKeyDown = (event: KeyboardEvent) => {
      // While a colour is being taken from the window, Escape only stops that.
      if (event.key !== 'Escape' || document.querySelector('.colour-picker')) return
      event.stopPropagation()
      setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  return { open, setOpen, root }
}
