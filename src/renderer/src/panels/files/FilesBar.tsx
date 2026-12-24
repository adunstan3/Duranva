import { useState, type DragEvent, type ReactNode } from 'react'
import { useFiles, type FileItem } from './items'

export const tabs = { home: 'Home', shared: 'Shared with me', local: 'Local files', deleted: 'Deleted' } as const
export type Tab = keyof typeof tabs

interface Props {
  /** The buttons to start with. */
  children: ReactNode
  /** Who is signed in. */
  person?: ReactNode
  search: string
  onSearch: (text: string) => void
  /** With only one, there's nothing to choose. */
  shown: readonly Tab[]
  tab: Tab
  onTab: (tab: Tab) => void
  selected: FileItem | null
  /** Something is being dragged that could come out of its folder. */
  onTakeOut?: () => void
}

/** Stays at the top while the files scroll. It gets a second row for what's selected. */
export function FilesBar({ children, person, search, onSearch, shown, tab, onTab, selected, onTakeOut }: Props) {
  return (
    <div className="files-bar" role="toolbar" aria-label="Files">
      <div>
        {children}
        <input type="search" aria-label="Find a file" placeholder="Find by name, folder or person" value={search} onChange={(event) => onSearch(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && onSearch('')} />
        {person}
      </div>
      {selected && (
        <div>
          <Selected item={selected} />
        </div>
      )}
      {shown.length > 1 && (
        <div className="files-tabs">
          {onTakeOut ? (
            <TakeOut onDrop={onTakeOut} />
          ) : (
            <div role="tablist" aria-label="Places">
              {shown.map((id) => (
                <button key={id} type="button" role="tab" aria-selected={id === tab} onClick={() => onTab(id)}>
                  {tabs[id]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Selected({ item }: { item: FileItem }) {
  const { startRenaming } = useFiles()
  return (
    <div className="selected-file" role="group" aria-label={`Selected: ${item.name}`}>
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
