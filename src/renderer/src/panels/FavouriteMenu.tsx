import { useState, type MouseEvent } from 'react'
import { changePreferences, usePreferences } from '../editor/preferences'
import { MenuAt, type MenuPosition } from './ContextMenu'

/** Right-clicking a library item offers to add it to the favourites, or take it out. */
export function useFavouriteMenu(id: string) {
  const [position, setPosition] = useState<MenuPosition | null>(null)
  const { favourites } = usePreferences()
  const isFavourite = favourites.includes(id)
  const close = () => setPosition(null)
  const onContextMenu = (event: MouseEvent) => {
    event.preventDefault()
    setPosition({ x: event.clientX, y: event.clientY })
  }
  const menu = position && (
    <MenuAt position={position} height={44} onClose={close}>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          close()
          changePreferences({ favourites: isFavourite ? favourites.filter((other) => other !== id) : [...favourites, id] })
        }}
      >
        {isFavourite ? 'Remove from favourites' : 'Add to favourites'}
      </button>
    </MenuAt>
  )
  return { onContextMenu, menu }
}
