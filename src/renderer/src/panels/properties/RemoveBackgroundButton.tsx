import { useState } from 'react'
import { useSession } from '../../document/useSession'
import { useEditor } from '../../editor/useEditor'
import { removeBackground } from '../../images/removeBackground'
import type { SceneElement } from '../../scene/model'

export function RemoveBackgroundButton({ image }: { image: SceneElement }) {
  const { editor } = useEditor()
  const { session } = useSession()
  const [isBusy, setIsBusy] = useState(false)
  const remove = async () => {
    setIsBusy(true)
    try {
      const asset = await removeBackground(image.asset!)
      // The image may have been deleted or changed in the meantime.
      if (editor.getState().scene.elements[image.id]?.asset === image.asset) editor.replaceImage(image.id, asset, image.uncut ?? image.asset)
    } catch (error) {
      // Electron puts its own words in front of errors from the desktop side.
      session.report(error instanceof Error ? new Error(error.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '')) : error)
    } finally {
      setIsBusy(false)
    }
  }
  return (
    <>
      <button type="button" disabled={isBusy} title="Remove the background, leaving only the subject" onClick={() => void remove()}>
        {isBusy ? 'Removing…' : 'BG remove'}
      </button>
      {image.uncut && (
        <button type="button" disabled={isBusy} title="Bring back parts that were removed, or remove more" onClick={() => editor.openDialog('cutout')}>
          Fix cutout
        </button>
      )}
    </>
  )
}
