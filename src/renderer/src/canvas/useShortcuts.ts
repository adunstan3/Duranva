import { useEffect, useRef, useState } from 'react'
import { findCommand } from '../editor/commands'
import type { DocumentSession } from '../document/session'
import type { Editor } from '../editor/editor'

const arrows: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }
}

/** These also work from a setting that was just changed, unless a value is still being typed. */
const isUndo = ({ key, ctrlKey }: KeyboardEvent) => ctrlKey && /^[zy]$/i.test(key)

/** Handles the keyboard for the canvas. Returns whether Space is held, which pans. */
export function useShortcuts(editor: Editor, session: DocumentSession, isBusy: () => boolean, cancel: () => void): boolean {
  const [spaceHeld, setSpaceHeld] = useState(false)
  const latest = useRef({ isBusy, cancel })
  useEffect(() => {
    latest.current = { isBusy, cancel }
  })

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const target = event.target as HTMLElement
      // Finding happens beside the drawing, which stays usable.
      const { dialog } = editor.getState()
      if (dialog && dialog !== 'find') return
      const isField = target.closest('input:not([type="range"]), textarea, select')
      if (isField && !(isUndo(event) && target.closest('.properties select, .properties input[type="number"]:not([data-typing])'))) return

      // Mid-drag, only Escape does anything: undoing or deleting then would corrupt the drag.
      if (latest.current.isBusy()) {
        if (event.key === 'Escape') latest.current.cancel()
        event.preventDefault()
        return
      }

      if (handle(event, target)) event.preventDefault()
    }

    function handle(event: KeyboardEvent, target: HTMLElement): boolean {
      const key = event.key.toLowerCase()
      if (event.altKey || event.defaultPrevented) return false
      const command = findCommand(event, editor)
      if (command) return run(() => command.run(editor, session))

      if (event.ctrlKey) {
        if (key === 'p') return run(() => editor.openDialog('export'))
        const hop = arrows[event.key]
        if (hop && !event.shiftKey && editor.getState().focused) return run(() => editor.focusNext(hop.x + hop.y))
        if (key === 'z' && event.shiftKey) return run(() => editor.redo())
        return false
      }

      if (key === ' ') {
        // Space still presses a button that has keyboard focus.
        if (target.closest('button')) return false
        return run(() => setSpaceHeld(true))
      }
      if (editor.getState().cropping && (key === 'escape' || key === 'enter')) return run(() => editor.stopCropping())
      if (key === 'escape') {
        return run(() => {
          const { tool, selection } = editor.getState()
          if (tool !== 'select') editor.setTool('select')
          else if (selection.length === 0) editor.leaveFocus(true)
          else editor.select([])
        })
      }
      if (key === 'backspace') return run(() => editor.deleteSelection())

      if ((key === 'enter' && !target.closest('button')) || key === 'f2') {
        const [id, ...others] = editor.getState().selection
        return !!id && others.length === 0 && run(() => editor.startEditing(id))
      }

      const arrow = target.closest('input') ? undefined : arrows[event.key]
      if (arrow) {
        const step = event.shiftKey ? 10 : 1
        return run(() => editor.moveSelection({ x: arrow.x * step, y: arrow.y * step }))
      }
      return false
    }

    function run(action: () => void): true {
      action()
      return true
    }

    const onKeyUp = (event: KeyboardEvent) => event.key === ' ' && setSpaceHeld(false)
    const onBlur = () => setSpaceHeld(false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [editor, session])

  return spaceHeld
}
