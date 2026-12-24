import { useState, type DragEvent, type ReactNode } from 'react'
import { orders, useFiles, type FileItem, type Order } from './items'

interface Props {
  /** The buttons to start with. */
  children: ReactNode
  search: string
  onSearch: (text: string) => void
  selected: FileItem | null
  order: Order
  onOrder: (order: Order) => void
  /** Not there without a server. */
  onNewFolder?: () => void
  /** Something is being dragged that could come out of its folder. */
  onTakeOut?: () => void
}

/** Stays at the top while the files scroll. */
export function FilesBar({ children, search, onSearch, selected, order, onOrder, onNewFolder, onTakeOut }: Props) {
  return (
    <div className="files-bar" role="toolbar" aria-label="Files">
      <div>
        {children}
        <input type="search" aria-label="Find a file" placeholder="Find by name, folder or person" value={search} onChange={(event) => onSearch(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && onSearch('')} />
      </div>
      <div>
        {onTakeOut ? <TakeOut onDrop={onTakeOut} /> : selected ? <Selected item={selected} /> : <p>Click a file to select it, or double-click to open it.</p>}
        {!onTakeOut && onNewFolder && (
          <>
            <button type="button" onClick={onNewFolder}>
              New folder
            </button>
            <select aria-label="Sort files" value={order} onChange={(event) => onOrder(event.target.value as Order)}>
              {Object.entries(orders).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
    </div>
  )
}

function Selected({ item }: { item: FileItem }) {
  const { startRenaming, select } = useFiles()
  return (
    <div className="selected-file" role="group" aria-label={`Selected: ${item.name}`}>
      <button type="button" className="close" aria-label="Clear selection" title="Clear selection" onClick={() => select(null)}>
        ×
      </button>
      <b>{item.name}</b>
      {allActions(item, startRenaming).map(({ label, title, run }) => (
        <button key={label} type="button" title={title} onClick={run}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** The same ones as in the menu of the right mouse button. */
export const allActions = (item: FileItem, startRenaming: (key: string) => void) => [
  { label: 'Open', title: undefined, run: item.open },
  ...(item.rename ? [{ label: 'Rename', title: undefined, run: () => startRenaming(item.key) }] : []),
  ...item.actions
]

function TakeOut({ onDrop }: { onDrop: () => void }) {
  const [isOver, setOver] = useState(false)
  const allow = (event: DragEvent) => {
    event.preventDefault()
    setOver(true)
  }
  return (
    <div className={`take-out${isOver ? ' over' : ''}`} onDragEnter={allow} onDragOver={allow} onDragLeave={() => setOver(false)} onDrop={(event) => (event.preventDefault(), onDrop())}>
      Drop here to take it out of its folder
    </div>
  )
}
