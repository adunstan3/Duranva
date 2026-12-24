import { useState } from 'react'
import { roles, type Answer, type Person, type Role } from '../../../../shared/sharing'
import { Dialog } from '../Dialog'
import { RoleSelect, usePeople } from '../Members'
import type { Shared } from './items'

/** Shares it, unless they can already do as much or more. Says whether that changed anything. */
async function shareWith({ kind, info }: Shared, person: string, role: Role): Promise<Answer<boolean>> {
  const { server } = window.duranva
  const members = await server.listMembers(kind, info.id)
  if (!members.ok) return members
  const now = members.value.find(({ id }) => id === person)
  if (now && roles.indexOf(now.role) >= roles.indexOf(role)) return { ok: true, value: false }
  const answer = await server.share(kind, info.id, person, role)
  return answer.ok ? { ok: true, value: true } : answer
}

/** Adds people to several drawings and folders at once. */
export function ShareDialog({ items, onClose }: { items: readonly Shared[]; onClose: () => void }) {
  const [text, setText] = useState('')
  const [role, setRole] = useState<Role>('editor')
  const [added, setAdded] = useState<readonly string[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [isBusy, setBusy] = useState(false)
  const found = usePeople(text)

  const add = async ({ id, name }: Person) => {
    setBusy(true)
    setProblem(null)
    const failed: string[] = []
    let reason = ''
    let isNew = false
    for (const item of items) {
      const answer = await shareWith(item, id, role)
      if (answer.ok) {
        isNew ||= answer.value
        continue
      }
      failed.push(item.info.name)
      reason = answer.message
    }
    setBusy(false)
    if (failed.length > 0) return setProblem(`Not shared with ${name}: ${failed.map((each) => `“${each}”`).join(', ')}. ${reason}`)
    const can = role === 'viewer' ? 'look at' : role === 'editor' ? 'edit' : 'edit and share'
    setAdded([...added, `${name} can ${isNew ? 'now' : 'already'} ${can} all ${items.length}.`])
    setText('')
  }

  return (
    <Dialog title={`Share ${items.length} items`} onClose={onClose}>
      <div className="members">
        <h3>Add people to all of them</h3>
        <div className="scale-row">
          <input type="text" aria-label="Find people" placeholder="Name or email" autoFocus value={text} onChange={(event) => setText(event.target.value)} />
          <RoleSelect label="What they can do" role={role} onChange={setRole} />
        </div>
        {found.length > 0 && (
          <ul aria-label="People found">
            {found.map((person) => (
              <li key={person.id}>
                <div>
                  <b>{person.name}</b>
                  <span>{person.email}</span>
                </div>
                <button type="button" disabled={isBusy} aria-label={`Share with ${person.name}`} onClick={() => void add(person)}>
                  Add
                </button>
              </li>
            ))}
          </ul>
        )}
        {problem && <p role="alert">{problem}</p>}
        <div role="status">
          {added.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </div>
        <p className="hint">Nobody loses anything they can already do.</p>
      </div>
    </Dialog>
  )
}
