import type { DocumentSession } from '../document/session'
import type { Editor } from '../editor/editor'
import type { Point } from '../scene/model'
import { readTikz } from './read'

/** Adds the pictures in some TikZ code as shapes, and says what's different. Throws if there's nothing to add. */
export function addTikz(editor: Editor, session: DocumentSession, code: string, at?: Point): void {
  const { elements, skipped } = readTikz(code)
  if (elements.length === 0) throw new Error(skipped.length > 0 ? `Nothing in this code could be turned into shapes. It has ${skipped.slice(0, 5).join(', ')}.` : 'There’s nothing to draw in this code.')
  editor.addCopies(elements, at)
  const done = `Added ${elements.length} ${elements.length === 1 ? 'shape' : 'shapes'} from TikZ.`
  const more = skipped.length > 6 ? `, and ${skipped.length - 6} more` : ''
  session.tell(skipped.length > 0 ? `${done} Left out: ${skipped.slice(0, 6).join(', ')}${more}.` : done)
}
