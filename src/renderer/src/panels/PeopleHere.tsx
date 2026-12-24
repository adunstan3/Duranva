import { useSyncExternalStore } from 'react'
import type { LiveDrawing } from '../live/drawing'
import { colourOf } from '../live/colours'

const mostShown = 5

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase())
    .slice(0, 2)
    .join('')

/** Who else has this drawing open. */
export function PeopleHere({ live }: { live: LiveDrawing }) {
  const people = useSyncExternalStore(live.subscribePeople, live.getPeople)
  // Someone can have it open twice.
  const others = [...new Map(people.map((each) => [each.person, each])).values()]
  if (others.length === 0) return null
  return (
    <ul className="people-here" aria-label="Also here">
      {others.slice(0, mostShown).map(({ person, name }) => (
        <li key={person} title={name} aria-label={name} style={{ background: colourOf(person) }}>
          {initialsOf(name)}
        </li>
      ))}
      {others.length > mostShown && <li title={others.slice(mostShown).map(({ name }) => name).join(', ')}>+{others.length - mostShown}</li>}
    </ul>
  )
}
