import { useCallback, useEffect, useState } from 'react'
import type { EditRequest, Mention } from '../../../shared/sharing'
import { useSession } from '../document/useSession'
import { usePopover } from './usePopover'

const formatDate = (time: string) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const refreshTime = 30_000

/** A bell on the home screen, with where others have mentioned this person. */
export function Mentions() {
  const { session } = useSession()
  const { open, setOpen, root } = usePopover()
  const [mentions, setMentions] = useState<readonly Mention[]>([])
  const [requests, setRequests] = useState<readonly EditRequest[]>([])
  const refresh = useCallback(async () => {
    const [answer, asked] = await Promise.all([window.duranva.server.listMentions(), window.duranva.server.listRequests()])
    if (answer.ok) setMentions(answer.value)
    if (asked.ok) setRequests(asked.value)
  }, [])
  useEffect(() => {
    void refresh()
    const onFocus = () => void refresh()
    const timer = setInterval(onFocus, refreshTime)
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [refresh])

  const unseen = mentions.filter(({ isSeen }) => !isSeen).length
  const count = unseen + requests.length
  const label =
    [unseen > 0 && (unseen === 1 ? '1 new mention' : `${unseen} new mentions`), requests.length > 0 && (requests.length === 1 ? '1 person asks to edit' : `${requests.length} requests to edit`)].filter(Boolean).join(', ') || 'Mentions'
  const answer = async ({ drawing, person }: EditRequest, isAllowed: boolean) => {
    const result = await window.duranva.server.answerRequest(drawing, person.id, isAllowed)
    if (!result.ok) session.report(new Error(result.message))
    await refresh()
  }
  return (
    <div className="popover-root mentions" ref={root}>
      <button type="button" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21h4" />
        </svg>
        {count > 0 && <span className="count">{count}</span>}
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label="Mentions">
          {count === 0 && mentions.length === 0 && <p>When someone mentions you in a comment, it shows here.</p>}
          {requests.length > 0 && (
            <ul className="requests" aria-label="Requests to edit">
              {requests.map((request) => (
                <li key={`${request.drawing} ${request.person.id}`}>
                  <span>
                    <b>{request.person.name}</b> would like to edit “{request.name}”
                  </span>
                  <button type="button" onClick={() => void answer(request, true)}>
                    Allow
                  </button>
                  <button type="button" onClick={() => void answer(request, false)}>
                    Not now
                  </button>
                </li>
              ))}
            </ul>
          )}
          {unseen > 0 && (
            <button type="button" className="see-all" onClick={() => void window.duranva.server.seeMentions(null).then(refresh)}>
              Mark all as read
            </button>
          )}
          <ul>
            {mentions.map(({ comment, thread, drawing, name, person, text, time, isSeen }) => (
              <li key={comment}>
                <button
                  type="button"
                  className={isSeen ? undefined : 'new'}
                  onClick={() => {
                    setOpen(false)
                    void session.openShared(drawing, thread)
                  }}
                >
                  <b>
                    {person} in “{name}”
                  </b>
                  <span>{formatDate(time)}</span>
                  <p>{text}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
