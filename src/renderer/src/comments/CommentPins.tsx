import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Comment, Thread } from '../../../shared/sharing'
import { anchorAt, placeOf, type Comments } from '../document/comments'
import { useServer } from '../document/server'
import { toCanvas, toScreen } from '../editor/camera'
import { useEditor } from '../editor/useEditor'
import { colourOf, initialsOf } from '../live/colours'
import { CloseIcon } from '../panels/CloseIcon'
import { CommentField } from './CommentField'
import { CommentText } from './CommentText'

const cardWidth = 300
const cardHeight = 340
const margin = 8

const formatDate = (time: string) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** Marks where people have commented, with the open thread beside its mark. */
export function CommentPins({ comments, isOwner }: { comments: Comments; isOwner: boolean }) {
  const { editor, state } = useEditor()
  const { scene, camera, view } = state
  const { threads, people, open, draft, isPlacing } = useSyncExternalStore(comments.subscribe, comments.getState)
  const server = useServer()
  const me = server.status === 'signed-in' ? server.person.id : null
  const isBusy = isPlacing || draft !== null || open !== null

  useEffect(() => {
    if (!isBusy) return
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && comments.close()
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [comments, isBusy])

  const opened = threads.find(({ id }) => id === open)
  const screenOf = (anchor: Thread['anchor']) => {
    const place = placeOf(scene, anchor)
    return place && toScreen(camera, { ...place, width: 0, height: 0 })
  }
  // One whose element is hidden still opens, in the corner.
  const cardAt = draft ? screenOf(draft) : opened ? (screenOf(opened.anchor) ?? { x: 0, y: 0 }) : null

  return (
    <div className="comment-pins">
      {threads
        .filter(({ id, isResolved }) => !isResolved || id === open)
        .map((thread) => {
          const place = screenOf(thread.anchor)
          const [first] = thread.comments
          return (
            place && (
              <button
                key={thread.id}
                type="button"
                className="comment-pin"
                aria-label={`Comment by ${first!.person.name}: ${first!.text}`}
                aria-expanded={thread.id === open}
                title={first!.text}
                style={{ transform: `translate(${place.x}px, ${place.y}px)`, background: colourOf(first!.person.colour) }}
                onClick={() => (thread.id === open ? comments.close() : comments.open(thread.id))}
              >
                {initialsOf(first!.person.name)}
              </button>
            )
          )
        })}
      {isPlacing && (
        <div
          className="comment-place"
          onClick={({ clientX, clientY, currentTarget }) => {
            const { left, top } = currentTarget.getBoundingClientRect()
            const under = document.elementsFromPoint(clientX, clientY).map((each) => each.closest<SVGElement>('[data-element-id]')?.dataset.elementId)
            comments.start(anchorAt(scene, under.find((id) => id && scene.elements[id]) ?? null, toCanvas(editor.getState().camera, { x: clientX - left, y: clientY - top })))
          }}
        >
          <p>Click where the comment should go, or press Escape.</p>
        </div>
      )}
      {cardAt && (
        <section
          key={open ?? 'new'}
          className="comment-card"
          aria-label={opened ? 'Comment' : 'New comment'}
          style={{
            width: cardWidth,
            maxHeight: cardHeight,
            left: Math.max(margin, Math.min(cardAt.x + 36, view.width - cardWidth - margin)),
            top: Math.max(margin, Math.min(cardAt.y - 32, view.height - cardHeight - margin))
          }}
        >
          {opened ? (
            <Card thread={opened} comments={comments} me={me} isOwner={isOwner} />
          ) : (
            <header>
              <b>New comment</b>
              <button type="button" className="icon" aria-label="Close comment" title="Close" onClick={() => comments.close()}>
                <CloseIcon />
              </button>
            </header>
          )}
          <CommentField comments={comments} people={people} me={me} isOwner={isOwner} label={opened ? 'Reply' : 'Comment'} />
        </section>
      )}
    </div>
  )
}

function Card({ thread, comments, me, isOwner }: { thread: Thread; comments: Comments; me: string | null; isOwner: boolean }) {
  const [problem, setProblem] = useState<string | null>(null)
  const act = (task: Promise<string | null>) => void task.then(setProblem)
  const canRemove = ({ person }: Comment, i: number) => isOwner || (person.id === me && (i > 0 || thread.comments.every((each) => each.person.id === me)))
  return (
    <>
      <header>
        <button type="button" onClick={() => act(comments.resolve(thread.id, !thread.isResolved))}>
          {thread.isResolved ? 'Open again' : 'Resolve'}
        </button>
        <button type="button" className="icon" aria-label="Close comment" title="Close" onClick={() => comments.close()}>
          <CloseIcon />
        </button>
      </header>
      {problem && <p role="alert">{problem}</p>}
      <ol>
        {thread.comments.map((comment, i) => (
          <li key={comment.id}>
            <div>
              <b>{comment.person.name}</b>
              <span>{formatDate(comment.time)}</span>
              {canRemove(comment, i) && (
                <button type="button" className="icon" aria-label={i === 0 ? 'Delete the whole conversation' : `Delete reply by ${comment.person.name}`} title={i === 0 ? 'Delete the whole conversation' : 'Delete'} onClick={() => act(comments.remove(comment.id))}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
                  </svg>
                </button>
              )}
            </div>
            <p>
              <CommentText comment={comment} />
            </p>
          </li>
        ))}
      </ol>
    </>
  )
}
