import { getAsset } from '../document/assets'
import type { DocumentSession } from '../document/session'
import type { Editor } from '../editor/editor'
import { fullImageBounds } from '../images/crop'
import type { SceneElement } from '../scene/model'
import { isLocked } from '../scene/tree'
import { convertSvg } from './svgShapes'

/** The selected picture, if it's a drawing that can be taken apart. */
export function selectedDrawing(editor: Editor): SceneElement | null {
  const { scene, selection } = editor.getState()
  const element = selection.length === 1 ? scene.elements[selection[0]!] : undefined
  if (element?.kind !== 'image' || !element.asset || isLocked(scene, element.id)) return null
  return getAsset(element.asset)?.type === 'image/svg+xml' ? element : null
}

/** Swaps the selected SVG picture for shapes that can be edited. */
export async function turnIntoShapes(editor: Editor, session: DocumentSession): Promise<void> {
  const picture = selectedDrawing(editor)
  if (!picture) return
  const { elements, changes } = await convertSvg(getAsset(picture.asset!)!.bytes, fullImageBounds(picture))
  if (elements.length === 0) throw new Error("There's nothing in this picture that can be turned into shapes.")
  editor.replaceWithGroup(picture.id, elements)
  if (picture.flipX || picture.flipY) changes.add('it is no longer flipped')
  const { width, height } = picture.crop
  if (width < 1 || height < 1) changes.add('the cropped parts show again')
  const done = `Turned into ${elements.length} ${elements.length === 1 ? 'shape' : 'shapes'}.`
  session.tell(changes.size > 0 ? `${done} Not everything could be kept exactly: ${[...changes].join('; ')}.` : done)
}
