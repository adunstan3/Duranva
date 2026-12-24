import { useCallback, useEffect, useState } from 'react'
import { roles, type Answer, type Member, type Person, type Role, type SharedKind } from '../../../shared/sharing'
import { useServer } from '../document/server'

const roleNames: Record<Role, string> = { viewer: 'Can look', editor: 'Can edit', owner: 'Owner' }

export const RoleSelect = ({ label, role, onChange }: { label: string; role: Role; onChange: (role: Role) => void }) => (
  <select aria-label={label} value={role} onChange={(event) => onChange(event.target.value as Role)}>
    {roles.map((each) => (
      <option key={each} value={each}>
        {roleNames[each]}
      </option>
    ))}
  </select>
)

/** Those whose name or email has this text in it. */
export function usePeople(text: string): readonly Person[] {
  const [found, setFound] = useState<readonly Person[]>([])
  useEffect(() => {
    let isCurrent = true
    const search = async () => {
      const answer = text.trim() ? await window.duranva.server.searchPeople(text) : null
      if (isCurrent) setFound(answer?.ok ? answer.value : [])
    }
    const timer = setTimeout(() => void search(), 200)
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [text])
  return found
}

/** Who a drawing or folder is shared with. Owners can change that. */
export function Members({ kind, id, isOwner, onLeave }: { kind: SharedKind; id: string; isOwner: boolean; onLeave: () => void }) {
  const server = useServer()
  const [members, setMembers] = useState<readonly Member[] | null>(null)
  const [text, setText] = useState('')
  const found = usePeople(text)
  const [role, setRole] = useState<Role>('editor')
  const [problem, setProblem] = useState<string | null>(null)
  const me = server.status === 'signed-in' ? server.person.id : null

  const load = useCallback(async () => {
    const answer = await window.duranva.server.listMembers(kind, id)
    if (answer.ok) setMembers(answer.value)
    else setProblem(answer.message)
  }, [kind, id])
  useEffect(() => void load(), [load])

  const change = async (request: Promise<Answer<null>>) => {
    const answer = await request
    setProblem(answer.ok ? null : answer.message)
    await load()
    return answer.ok
  }
  const add = async (person: string) => {
    if (await change(window.duranva.server.share(kind, id, person, role))) setText('')
  }
  const remove = async (person: string) => {
    if ((await change(window.duranva.server.unshare(kind, id, person))) && person === me) onLeave()
  }
  const others = found.filter((person) => !members?.some((member) => member.id === person.id))

  return (
    <div className="members">
      {isOwner && (
        <>
          <h3>Add people</h3>
          <div className="scale-row">
            <input type="text" aria-label="Find people" placeholder="Name or email" value={text} onChange={(event) => setText(event.target.value)} />
            <RoleSelect label="What they can do" role={role} onChange={setRole} />
          </div>
        </>
      )}
      {others.length > 0 && (
        <ul aria-label="People found">
          {others.map(({ id: person, name, email }) => (
            <li key={person}>
              <div>
                <b>{name}</b>
                <span>{email}</span>
              </div>
              <button type="button" aria-label={`Share with ${name}`} onClick={() => void add(person)}>
                Add
              </button>
            </li>
          ))}
        </ul>
      )}
      {text.trim() && others.length === 0 && <p className="hint">Nobody else found.</p>}
      {problem && <p role="alert">{problem}</p>}
      {isOwner && <hr />}
      <h3>People with access</h3>
      <ul aria-label="Shared with">
        {members?.map((member) => (
          <li key={member.id}>
            <div>
              <b>
                {member.name}
                {member.id === me && ' (you)'}
              </b>
              <span>{member.email}</span>
            </div>
            {isOwner ? (
              <RoleSelect label={`What ${member.name} can do`} role={member.role} onChange={(next) => void change(window.duranva.server.share(kind, id, member.id, next))} />
            ) : (
              <span>{roleNames[member.role]}</span>
            )}
            {(isOwner || member.id === me) && (
              <button type="button" aria-label={member.id === me ? 'Leave' : `Stop sharing with ${member.name}`} onClick={() => void remove(member.id)}>
                {member.id === me ? 'Leave' : 'Remove'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
