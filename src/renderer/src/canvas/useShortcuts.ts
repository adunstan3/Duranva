import { useEffect, useRef, useState } from 'react'
import { findCommand } from '../editor/commands'
import { changePreferences, getPreferences } from '../editor/preferences'
import type { DocumentSession } from '../document/session'
import type { Editor, Tool } from '../editor/editor'

const toolKeys: Record<string, Tool> = {
  v: 'select',
  h: 'hand',
  r: 'rectangle',
  o: 'ellipse',
  t: 'text',
  y: 'triangle',
  d: 'diamond',
  p: 'polygon',
  a: 'arrow',
  l: 'line',
  s: 'section',
  n: 'note'
}

const arrows: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }
}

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
      if (editor.getState().dialog) return
      if (target.closest('input:not([type="range"]), textarea, select')) return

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
        if (key === 'z') return run(() => (event.shiftKey ? editor.redo() : editor.undo()))
        if (key === 'y') return run(() => editor.redo())
        if (key === 'a') return run(() => editor.selectAll())
        if (key === '0') return run(() => editor.resetZoom())
        if (key === '=' || key === '+') return run(() => editor.zoomBy(1.25))
        if (key === '-' || key === '_') return run(() => editor.zoomBy(0.8))
        return false
      }

      if (key === ' ') {
        // Space still presses a button that has keyboard focus.
        if (target.closest('button')) return false
        return run(() => setSpaceHeld(true))
      }
      if (editor.getState().cropping && (key === 'escape' || key === 'enter')) return run(() => editor.stopCropping())
      if (event.shiftKey && event.code === 'Digit1') return run(() => editor.zoomToFit())
      if (key === 'escape') {
        return run(() => {
          if (editor.getState().tool === 'select') editor.select([])
          else editor.setTool('select')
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
      if (event.shiftKey && key === 'r') return run(() => changePreferences({ rulers: !getPreferences().rulers }))
      const tool = toolKeys[key]
      if (tool && !event.shiftKey) return run(() => editor.setTool(tool))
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
