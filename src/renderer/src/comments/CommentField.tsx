import { useEffect, useRef, useState } from 'react'
import type { Person } from '../../../shared/sharing'
import type { Comments } from '../document/comments'

const mostOffered = 6
const longestComment = 5000

/** What's being typed after an @, up to the cursor. */
const nameBeing = (text: string, cursor: number) => /(?:^|\s)@([^@\n]{0,60})$/.exec(text.slice(0, cursor))?.[1] ?? null

const matches = ({ name, email }: Person, typed: string) => {
  const wanted = typed.toLowerCase()
  return [name, email, ...name.split(' ').slice(1)].some((each) => each.toLowerCase().startsWith(wanted))
}

interface Props {
  comments: Comments
  people: readonly Person[]
  me: string | null
  /** Owners can also mention people who don't have the drawing yet, which shares it with them. */
  isOwner: boolean
  label: string
}

/** For writing a comment. Typing @ offers people. */
export function CommentField({ comments, people, me, isOwner, label }: Props) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [cursor, setCursor] = useState(0)
  const [others, setOthers] = useState<readonly Person[]>([])
  const [current, setCurrent] = useState(0)
  const [isListClosed, setIsListClosed] = useState(false)
  const [chosen, setChosen] = useState<readonly Person[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  const typed = nameBeing(text, cursor)
  const search = isOwner && typed !== null && typed.trim().length > 1 ? typed.trim() : null
  useEffect(() => {
    if (!search) return
    let isCurrent = true
    const timer = setTimeout(() => {
      void window.duranva.server.searchPeople(search).then((answer) => isCurrent && setOthers(answer.ok ? answer.value : []))
    }, 200)
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [search])

  const known = new Set(people.map(({ id }) => id))
  const offered =
    typed === null || isListClosed
      ? []
      : [
          ...people.filter((person) => person.id !== me && matches(person, typed)).map((person) => ({ person, isNew: false })),
          ...(search ? others.filter((person) => !known.has(person.id) && matches(person, typed)).map((person) => ({ person, isNew: true })) : [])
        ].slice(0, mostOffered)
  const marked = Math.min(current, offered.length - 1)

  const change = (next: string, at: number) => {
    setText(next)
    setCursor(at)
    setCurrent(0)
    setIsListClosed(false)
  }

  const choose = async ({ person, isNew }: (typeof offered)[number]) => {
    if (isNew) {
      const answer = await window.duranva.server.share('drawing', comments.drawing, person.id, 'viewer')
      if (!answer.ok) return setProblem(answer.message)
      await comments.refresh()
    }
    const start = cursor - typed!.length
    const next = `${text.slice(0, start)}${person.name} ${text.slice(cursor)}`
    const at = start + person.name.length + 1
    setChosen([...chosen, person])
    change(next, at)
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(at, at)
    })
  }

  const send = async () => {
    if (!text.trim() || isBusy) return
    // Two people can have the same name. The one that was picked is meant.
    const mentioned = people.filter((person) => text.includes(`@${person.name}`) && (chosen.some(({ id }) => id === person.id) || !chosen.some(({ name }) => name === person.name)))
    setIsBusy(true)
    const refusal = await comments.send(text.trim(), mentioned.map(({ id }) => id))
    setIsBusy(false)
    setProblem(refusal)
    if (refusal) return
    setText('')
    setChosen([])
  }

  return (
    <form
      className="comment-field"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      {offered.length > 0 && (
        <ul role="listbox" aria-label="People to mention">
          {offered.map((option, i) => (
            <li
              key={option.person.id}
              role="option"
              aria-selected={i === marked}
              // The field keeps the cursor.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setCurrent(i)}
              onClick={() => void choose(option)}
            >
              <b>{option.person.name}</b>
              <span>{option.isNew ? 'Not shared with them yet. This shares it.' : option.person.email}</span>
            </li>
          ))}
        </ul>
      )}
      <textarea
        ref={field}
        aria-label={label}
        placeholder={`${label}. Type @ to mention someone.`}
        autoFocus
        rows={2}
        maxLength={longestComment}
        value={text}
        onChange={({ target }) => change(target.value, target.selectionStart)}
        onSelect={({ currentTarget }) => setCursor(currentTarget.selectionStart)}
        onKeyDown={(event) => {
          event.stopPropagation()
          const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
          if (offered.length > 0 && step) {
            event.preventDefault()
            setCurrent((marked + step + offered.length) % offered.length)
          } else if (offered.length > 0 && (event.key === 'Enter' || event.key === 'Tab')) {
            event.preventDefault()
            void choose(offered[marked]!)
          } else if (event.key === 'Escape') {
            event.preventDefault()
            if (offered.length > 0) setIsListClosed(true)
            else comments.close()
          } else if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            void send()
          }
        }}
      />
      {problem && <p role="alert">{problem}</p>}
      <button type="submit" className="primary" disabled={!text.trim() || isBusy}>
        Send
      </button>
    </form>
  )
}
