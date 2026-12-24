import { addAsset, getAsset } from '../document/assets'
import { importImages } from '../images/importImages'
import { picturesFor, type SceneElement } from '../scene/model'
import { parseMarking, type Marking } from '../scene/settings'
import { parseElements } from '../scene/validate'
import { readCells } from '../text/table'
import { isTikz } from '../tikz/read'
import { copiedType, markingType, picturesType } from '../../../shared/clipboard'
import type { Editor } from './editor'

const step = 20

/** Handles the browser's own copy and paste events, so the clipboard is only read when asked to. */
export function connectClipboard(editor: Editor, report: (error: unknown) => void, addCode: (code: string) => void): () => void {
  let pasteCount = 0

  // Text fields keep their normal copy and paste.
  const isTyping = () => document.activeElement?.matches('input:not([type="range"]), textarea') ?? false

  function copy(event: ClipboardEvent): boolean {
    const elements = editor.copySelection()
    if (isTyping() || elements.length === 0 || !event.clipboardData) return false
    event.preventDefault()
    event.clipboardData.setData(copiedType, JSON.stringify(elements))
    // Another window doesn't have them.
    const pictures = packPictures(elements)
    if (pictures) event.clipboardData.setData(picturesType, pictures)
    const marking = editor.copiedMarking()
    if (marking) event.clipboardData.setData(markingType, JSON.stringify(marking))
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
    const data = event.clipboardData.getData(copiedType)
    const pictures = event.clipboardData.getData(picturesType)
    const marked = event.clipboardData.getData(markingType)
    const files = [...event.clipboardData.files]
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').trimEnd()
    if (!data) {
      // Excel adds a picture of the cells as well. A single column has no tabs, but the table tool says what it is.
      if (isTikz(text) && editor.getState().tool !== 'table') addCode(text)
      else if (text.includes('\t') || (text && editor.getState().tool === 'table')) editor.addTable(readCells(text))
      else if (files.length > 0) importImages(editor, files).catch(report)
      else if (text) editor.addText(text)
      else return
      event.preventDefault()
      return
    }
    event.preventDefault()
    let elements: SceneElement[]
    let marking: Marking | null
    try {
      elements = parseElements(JSON.parse(data))
      marking = marked ? parseMarking(JSON.parse(marked)) : null
    } catch {
      // Not something we wrote, so there's nothing to paste.
      return
    }
    const finish = () => {
      const { length } = elements
      const complete = elements
        .filter((e) => !e.asset || getAsset(e.asset))
        .map((e) => (e.uncut && !getAsset(e.uncut) ? { ...e, uncut: null } : e))
      pasteCount++
      editor.paste(complete, { x: pasteCount * step, y: pasteCount * step }, marking)
      if (complete.length < length) report(new Error("A picture couldn't be copied from the other drawing. Copy it by itself, or add its file."))
    }
    const missing = elements.flatMap(picturesFor).some((id) => !getAsset(id))
    if (missing && pictures) unpackPictures(pictures).then(finish, finish)
    else finish()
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

/** The clipboard isn't made for more than this. */
const mostPictures = 100 * 1024 * 1024

function packPictures(elements: readonly SceneElement[]): string | null {
  const ids = [...new Set(elements.flatMap(picturesFor))].filter((id) => getAsset(id))
  const size = ids.reduce((sum, id) => sum + getAsset(id)!.bytes.length, 0)
  return ids.length === 0 || size > mostPictures ? null : JSON.stringify(ids.map((id) => toBase64(getAsset(id)!.bytes)))
}

/** Pictures get their names from what's in them again, so nothing can pass for another one. */
async function unpackPictures(data: string): Promise<void> {
  const pictures: unknown = JSON.parse(data)
  if (!Array.isArray(pictures)) return
  for (const picture of pictures) if (typeof picture === 'string') await addAsset(Uint8Array.from(atob(picture), (letter) => letter.charCodeAt(0)))
}

function toBase64(bytes: Uint8Array): string {
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += 0x8000) parts.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)))
  return btoa(parts.join(''))
}

function textOf(elements: readonly SceneElement[]): string {
  return elements
    .map((e) => e.text)
    .filter(Boolean)
    .join('\n')
}
