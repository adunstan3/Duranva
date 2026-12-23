import { useState } from 'react'
import { locationName } from '../document/session'
import { useSession } from '../document/useSession'

/** The name in the middle of the top bar. Double-clicking it renames the file. */
export function DocumentName() {
  const { session, state } = useSession()
  const [renaming, setRenaming] = useState(false)
  const { location } = state
  if (!location) return null
  const name = locationName(location) ?? 'Untitled draft'
  if ('shared' in location && location.shared.role === 'viewer') return <b className="document-name">{name}</b>
  if (!renaming) {
    return (
      <b className="document-name" title="Double-click to rename" onDoubleClick={() => setRenaming(true)}>
        {name}
      </b>
    )
  }
  const finish = (value: string) => {
    setRenaming(false)
    if (value.trim() !== name) void session.rename(value.trim())
  }
  return (
    <input
      className="document-name"
      aria-label="File name"
      autoFocus
      spellCheck={false}
      defaultValue={name}
      onFocus={(event) => event.target.select()}
      onBlur={(event) => finish(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') event.currentTarget.blur()
        else if (event.key === 'Escape') {
          event.currentTarget.value = name
          event.currentTarget.blur()
        }
      }}
    />
  )
}
