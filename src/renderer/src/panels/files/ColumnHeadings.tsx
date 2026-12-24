import { nextOrder, type Column, type Order } from './items'

const columns: readonly { readonly id: Column; readonly label: string; readonly ways: readonly [string, string] }[] = [
  { id: 'name', label: 'Name', ways: ['A to Z', 'Z to A'] },
  { id: 'owner', label: 'Owner', ways: ['mine first', 'mine last'] },
  { id: 'marking', label: 'Classification', ways: ['highest first', 'lowest first'] },
  { id: 'changed', label: 'Last changed', ways: ['newest first', 'oldest first'] }
]

interface Props {
  order: Order | null
  onOrder: (order: Order | null) => void
  /** The heading of the column that says where files are, if there is one. */
  place?: string
  /** Files on this computer have no owner that the app knows of. */
  hasOwner?: boolean
}

/** Above the files. A click on one sorts by it. */
export function ColumnHeadings({ order, onOrder, place, hasOwner = true }: Props) {
  return (
    <div className={`column-headings${place ? ' with-place' : ''}${hasOwner ? ' with-owner' : ''}`} role="group" aria-label="Sort files">
      {columns.filter(({ id }) => id !== 'owner' || hasOwner).map(({ id, label, ways }) => {
        const isSorted = order?.column === id
        const next = nextOrder(order, id)
        return [
          id === (hasOwner ? 'owner' : 'marking') && place && <span key="place">{place}</span>,
          <button key={id} type="button" className={id} aria-pressed={isSorted} title={next ? `Sort ${ways[next.isReversed ? 1 : 0]}` : 'Back to the usual order'} onClick={() => onOrder(next)}>
            {label}
            {isSorted && <span role="img" aria-label={ways[order.isReversed ? 1 : 0]}>{order.isReversed ? '▼' : '▲'}</span>}
          </button>
        ]
      })}
    </div>
  )
}
