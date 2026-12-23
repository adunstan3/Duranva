import { getAsset } from '../document/assets'
import { importImages } from '../images/importImages'
import type { SceneElement } from '../scene/model'
import { parseElements } from '../scene/validate'
import { readCells } from '../text/table'
import type { Editor } from './editor'

const elementsType = 'application/x-duranva'
const step = 20

/** Handles the browser's own copy and paste events, so the clipboard is only read when asked to. */
export function connectClipboard(editor: Editor, report: (error: unknown) => void): () => void {
  let pasteCount = 0

  // Text fields keep their normal copy and paste.
  const isTyping = () => document.activeElement?.matches('input:not([type="range"]), textarea') ?? false

  function copy(event: ClipboardEvent): boolean {
    const elements = editor.copySelection()
    if (isTyping() || elements.length === 0 || !event.clipboardData) return false
    event.preventDefault()
    event.clipboardData.setData(elementsType, JSON.stringify(elements))
    event.clipboardData.setData('text/plain', textOf(elements))
    pasteCount = 0
    return true
  }

  function onCut(event: ClipboardEvent): void {
    // Cutting leaves a gap, so the first paste goes back in the same place.
    if (copy(event)) {
      editor.deleteSelection()
      pasteCount = -1
    }
  }

  function onPaste(event: ClipboardEvent): void {
    if (isTyping() || !event.clipboardData) return
    const data = event.clipboardData.getData(elementsType)
    const files = [...event.clipboardData.files]
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').trimEnd()
    if (!data) {
      // Excel adds a picture of the cells as well. A single column has no tabs, but the table tool says what it is.
      if (text.includes('\t') || (text && editor.getState().tool === 'table')) editor.addTable(readCells(text))
      else if (files.length > 0) importImages(editor, files).catch(report)
      else if (text) editor.addText(text)
      else return
      event.preventDefault()
      return
    }
    event.preventDefault()
    try {
      const elements = parseElements(JSON.parse(data)).filter((e) => !e.asset || getAsset(e.asset))
      pasteCount++
      editor.paste(elements, { x: pasteCount * step, y: pasteCount * step })
    } catch {
      // Not something we wrote, so there's nothing to paste.
    }
  }

  const onCopy = (event: ClipboardEvent) => void copy(event)
  document.addEventListener('copy', onCopy)
  document.addEventListener('cut', onCut)
  document.addEventListener('paste', onPaste)
  return () => {
    document.removeEventListener('copy', onCopy)
    document.removeEventListener('cut', onCut)
    document.removeEventListener('paste', onPaste)
  }
}

function textOf(elements: readonly SceneElement[]): string {
  return elements
    .map((e) => e.text)
    .filter(Boolean)
    .join('\n')
}
