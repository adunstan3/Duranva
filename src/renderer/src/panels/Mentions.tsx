import { useCallback, useEffect, useState } from 'react'
import type { Mention } from '../../../shared/sharing'
import { useSession } from '../document/useSession'
import { usePopover } from './usePopover'

const formatDate = (time: string) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const refreshTime = 30_000

/** A bell on the home screen, with where others have mentioned this person. */
export function Mentions() {
  const { session } = useSession()
  const { open, setOpen, root } = usePopover()
  const [mentions, setMentions] = useState<readonly Mention[]>([])
  const refresh = useCallback(async () => {
    const answer = await window.duranva.server.listMentions()
    if (answer.ok) setMentions(answer.value)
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

  const count = mentions.filter(({ isSeen }) => !isSeen).length
  const label = count === 0 ? 'Mentions' : count === 1 ? '1 new mention' : `${count} new mentions`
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
          {mentions.length === 0 && <p>When someone mentions you in a comment, it shows here.</p>}
          {count > 0 && (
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
