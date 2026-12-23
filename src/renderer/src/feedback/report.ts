import { strToU8, zipSync, type Zippable } from 'fflate'
import type { Diagnostics } from '../../../shared/api'
import type { Editor } from '../editor/editor'

/** What the window looked like just before the report was opened. */
let picture: Uint8Array<ArrayBuffer> | null = null

export const latestPicture = () => picture

export async function openFeedback(editor: Editor): Promise<void> {
  // A report without a picture is still worth having.
  picture = await window.duranva.captureWindow().catch(() => null)
  editor.openDialog('feedback')
}

export interface Report extends Diagnostics {
  readonly description: string
  readonly picture: Uint8Array | null
  readonly drawing: Uint8Array | null
}

/** Packs a report into one file that can be opened without Duranva. */
export function packReport({ description, system, log, picture, drawing }: Report): Uint8Array {
  const text = `What happened\n\n${description.trim() || '(nothing written)'}\n\nComputer\n\n${system}\n`
  const files: Zippable = {
    'report.txt': strToU8(text.replace(/\r?\n/g, '\r\n')),
    'log.txt': strToU8(log)
  }
  if (picture) files['window.png'] = picture
  if (drawing) files['drawing.drva'] = drawing
  return zipSync(files)
}
