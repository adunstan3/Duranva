import { useState } from 'react'
import { isOnline } from '../editor/connection'
import { useEditor } from '../editor/useEditor'
import { usePreferences } from '../editor/preferences'
import { isSensitive, sectionsAbove, versionsAbove } from '../scene/marking'
import { Dialog } from './Dialog'
import { OnlineNote } from './OnlineWarning'

/** Shown when a section and the drawing around it wouldn't agree. */
export function MarkingChangeDialog() {
  const { editor, state } = useEditor()
  const { classifications } = usePreferences()
  const { scene, markingRequest } = state
  const wanted = markingRequest?.marking
  const [isWarned] = useState(() => !!wanted && isSensitive(wanted) && isOnline())
  if (!wanted) return null
  const close = () => editor.openDialog(null)
  const section = markingRequest.section ? scene.elements[markingRequest.section] : null

  const versions = versionsAbove(scene.settings.versions, wanted, classifications)
  if (!section && sectionsAbove(scene, wanted, classifications).length === 0) {
    const [it, them] = versions.length === 1 ? ['this saved version', 'it'] : ['these saved versions', 'them']
    return (
      <Dialog
        title={`Delete ${versions.length === 1 ? 'a saved version' : `${versions.length} saved versions`}?`}
        onClose={close}
        footer={
          <>
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button type="button" className="primary" onClick={() => editor.confirmLowering()}>
              Delete {them} and mark as {wanted.text}
            </button>
          </>
        }
      >
        <p>
          The file also holds {it} with a higher classification than {wanted.text}. To lower the drawing, {it} {versions.length === 1 ? 'has' : 'have'} to be deleted:
        </p>
        <ul>
          {versions.map(({ id, name }) => (
            <li key={id}>{name}</li>
          ))}
        </ul>
      </Dialog>
    )
  }
  if (!section) {
    const names = sectionsAbove(scene, wanted, classifications).map((e) => e.name)
    return (
      <Dialog title="Some sections are higher" onClose={close}>
        <p>The drawing can&apos;t be {wanted.text}, because these sections have a higher classification. Change them first.</p>
        <ul>
          {names.map((name, i) => (
            <li key={i}>{name}</li>
          ))}
        </ul>
      </Dialog>
    )
  }
  return (
    <Dialog
      title="Raise the whole drawing?"
      onClose={close}
      footer={
        <>
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={() => editor.confirmMarking(isWarned)}>
            Change both to {wanted.text}
          </button>
        </>
      }
    >
      <p>
        {wanted.text} is higher than the classification of the drawing{scene.settings.marking && `, which is ${scene.settings.marking.text}`}. If {section.name} becomes{' '}
        {wanted.text}, the whole drawing does too.
      </p>
      <p>So do the sections that match the overall document. The others keep their own classification.</p>
      {isWarned && <OnlineNote marking={wanted} />}
    </Dialog>
  )
}
