import { useState } from 'react'
import { allCommands, canChangeShortcut, changeShortcut, isReservedKey, pressedKeys, shortcutOf } from '../editor/commands'
import { changePreferences, usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'
import { Dialog } from './Dialog'
import { rank } from './search'

/** Commands that share a key, such as Lock and Unlock, are changed together. */
const rows = allCommands.filter(canChangeShortcut).reduce<{ label: string; names: string[]; keys: string | undefined }[]>((all, { label, shortcut }) => {
  const name = label.replace(/…$/, '')
  const same = shortcut && all.find((row) => row.keys === shortcut)
  if (same) same.names.push(name)
  else all.push({ label, names: [name], keys: shortcut })
  return all
}, [])

export function ShortcutsDialog() {
  const { editor } = useEditor()
  const { shortcuts } = usePreferences()
  const [query, setQuery] = useState('')
  const [waiting, setWaiting] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  const onKeyDown = (event: React.KeyboardEvent, label: string) => {
    if (waiting !== label || event.key === 'Tab') return
    event.preventDefault()
    event.stopPropagation()
    if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(event.key)) return
    if (event.key === 'Escape') return setWaiting(null)
    const keys = pressedKeys(event.nativeEvent)
    if (event.altKey || event.metaKey || isReservedKey(keys)) return setMessage(`${event.altKey ? 'Alt' : keys} can’t be used. Try another key.`)
    const taken = changeShortcut(label, keys)
    setMessage(taken ? `${keys} was used for “${taken}”, which now has no shortcut.` : '')
    setWaiting(null)
  }

  return (
    <Dialog
      title="Keyboard shortcuts"
      onClose={() => editor.openDialog(null)}
      wide
      footer={
        <>
          <button
            type="button"
            disabled={Object.keys(shortcuts).length === 0}
            onClick={() => {
              changePreferences({ shortcuts: {} })
              setMessage('All shortcuts are back to normal.')
            }}
          >
            Reset all
          </button>
          <button type="button" className="primary" onClick={() => editor.openDialog(null)}>
            Done
          </button>
        </>
      }
    >
      <p>Click a shortcut, then press the new keys.</p>
      <input type="search" className="shortcut-search" aria-label="Search shortcuts" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
      <p className="hint" role="status">
        {message}
      </p>
      <ul className="shortcuts">
        {rows
          .filter(({ names }) => !query.trim() || rank(query, names.join(' ')) !== null)
          .map(({ label, names }) => {
            const keys = shortcutOf(allCommands.find((command) => command.label === label)!)
            return (
              <li key={label}>
                <span>{names.join(' / ')}</span>
                <button
                  type="button"
                  aria-label={`Shortcut for ${names[0]}: ${keys ?? 'none'}`}
                  aria-pressed={waiting === label}
                  onClick={() => {
                    setMessage('')
                    setWaiting(label)
                  }}
                  onBlur={() => setWaiting((now) => (now === label ? null : now))}
                  onKeyDown={(event) => onKeyDown(event, label)}
                >
                  {waiting === label ? 'Press keys…' : (keys ?? 'None')}
                </button>
                <button type="button" aria-label={`Remove shortcut for ${names[0]}`} title="Remove" disabled={!keys} onClick={() => changeShortcut(label, '')}>
                  ×
                </button>
              </li>
            )
          })}
      </ul>
    </Dialog>
  )
}
