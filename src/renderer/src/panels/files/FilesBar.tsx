import { useState, type DragEvent, type ReactNode } from 'react'
import { commonActions, useFiles, type Action, type FileItem } from './items'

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
  selected: readonly FileItem[]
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
      {selected.length > 0 && (
        <div>
          <Selected items={selected} />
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

function Selected({ items }: { items: readonly FileItem[] }) {
  const { startRenaming } = useFiles()
  return (
    <div className="selected-file" role="group" aria-label="Selected">
      <span role="status">{items.length} selected</span>
      {actionsOf(items, startRenaming).map(({ label, title, run }) => (
        <button key={label} type="button" title={title} onClick={run}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** The same ones as in the menu of the right mouse button. */
export function actionsOf(items: readonly FileItem[], startRenaming: (key: string) => void): readonly Action[] {
  const [item] = items
  if (!item) return []
  if (items.length > 1) return commonActions(items)
  return [...(item.open ? [{ label: 'Open', run: item.open }] : []), ...(item.rename ? [{ label: 'Rename', run: () => startRenaming(item.key) }] : []), ...item.actions]
}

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
