import type { HTMLAttributes, ReactNode } from 'react'
import { formatDay, formatMoment, isAboveCui, useFiles, type FileItem } from './items'

const icons = {
  drawing: 'M6 3h8l4 4v14H6zM14 3v4h4',
  folder: 'M3 6h6l2 2h10v11H3z'
}

interface Props {
  item: FileItem
  icon?: keyof typeof icons
  /** Where it is, if the list doesn't show that. */
  place?: string
  /** Not there for files on this computer. */
  owner?: string
  marking?: string | null
  /** Who changed it last. */
  person?: string
  changed?: number | string | null
  /** Behind the name. */
  note?: string
  title?: string
  /** In front of everything else. */
  start?: ReactNode
  drag?: HTMLAttributes<HTMLDivElement> & { readonly draggable?: boolean }
}

/** One line for a file or folder. A click selects it, and the home screen opens it with a double click. */
export function FileRow({ item, icon = 'drawing', place, owner, marking = null, person, changed, note, title, start, drag }: Props) {
  const { selected, renaming, select, startRenaming, openMenu } = useFiles()
  const { key, name } = item
  const isSelected = selected.includes(key)
  const isRenaming = renaming === key
  const { className = '', ...handlers } = drag ?? {}
  const finish = (value: string) => {
    startRenaming(null)
    const next = value.trim()
    if (next && next !== name) item.rename?.(next)
  }
  const cells = (
    <>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={icons[icon]} />
      </svg>
      {isRenaming ? (
        <input
          type="text"
          autoFocus
          aria-label="New name"
          maxLength={200}
          defaultValue={name}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => finish(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') event.currentTarget.value = name
            if (event.key === 'Escape' || event.key === 'Enter') event.currentTarget.blur()
          }}
        />
      ) : (
        <span className="name">
          <b>{name}</b>
          {note && <small>{note}</small>}
        </span>
      )}
      {place !== undefined && <span className="cell">{place}</span>}
      {owner !== undefined && <span className="cell">{owner}</span>}
      <span className="cell">{marking}</span>
      <span className="cell" title={changed ? formatMoment(changed) : undefined}>
        {[person, changed && formatDay(changed)].filter(Boolean).join(' · ')}
      </span>
    </>
  )
  return (
    <div
      {...handlers}
      draggable={drag?.draggable && !isRenaming}
      className={`file-row ${place === undefined ? '' : 'with-place '}${owner === undefined ? '' : 'with-owner '}${className}${isSelected ? ' selected' : ''}${isAboveCui(marking) ? ' above-cui' : ''}`}
      onContextMenu={(event) => {
        event.preventDefault()
        // One of several keeps them all selected, so that the menu is about all of them.
        if (!isSelected) select(key)
        openMenu(item, { x: event.clientX, y: event.clientY })
      }}
    >
      {start}
      {isRenaming ? (
        <div className="file">{cells}</div>
      ) : (
        <button
          type="button"
          className="file"
          aria-pressed={isSelected}
          title={title}
          onClick={(event) => select(key, { ctrlKey: event.ctrlKey || event.metaKey, shiftKey: event.shiftKey })}
          data-key={key}
          onKeyDown={(event) => {
            if (event.key === 'F2' && item.rename) startRenaming(key)
            if (event.key !== 'Enter') return
            event.preventDefault()
            item.open?.()
          }}
        >
          {cells}
        </button>
      )}
    </div>
  )
}
