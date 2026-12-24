import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { memeArt, memeElements, memePrefix, memes, type Meme } from '../library/memes'
import { symbolType } from './symbolType'

function MemeTile({ meme }: { meme: Meme }) {
  const { editor } = useEditor()
  const { session } = useSession()
  return (
    <div className="own-tile">
      <button
        type="button"
        className="tile"
        aria-label={meme.name}
        title={`${meme.name}. Click to add, or drag it to the canvas. Double-click the words to change them.`}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData(symbolType, memePrefix + meme.id)
        }}
        onClick={() => memeElements(meme).then((elements) => editor.addCopies(elements, undefined, false)).catch(session.report)}
      >
        <svg viewBox={`0 0 ${meme.width} ${meme.height}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: memeArt(meme) }} />
        <span>{meme.name}</span>
      </button>
    </div>
  )
}

/** Jokes to fill in, below everything that's for work. */
export function MemeTemplates({ matches }: { matches: (text: string) => boolean }) {
  const shown = memes.filter(({ name, keywords }) => matches(`${name} ${keywords} meme templates funny joke`))
  if (shown.length === 0) return null
  return (
    <details open>
      <summary>Joke templates</summary>
      <div className="own-tiles">
        {shown.map((meme) => (
          <MemeTile key={meme.id} meme={meme} />
        ))}
      </div>
    </details>
  )
}
