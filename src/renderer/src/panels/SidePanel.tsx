import { useState } from 'react'
import { CommentsPanel } from '../comments/CommentsPanel'
import { useSession } from '../document/useSession'
import { usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'
import { categories } from '../library/drawing'
import { searchLibrary, symbolArt, symbolName } from '../library/library'
import {
  affiliations,
  echelons,
  militaryGroups,
  militaryId,
  type Affiliation,
  type Echelon
} from '../library/military'
import { useOwnItems } from '../library/ownItems'
import { SymbolArt } from '../library/SymbolArt'
import { useFavouriteMenu } from './FavouriteMenu'
import { MemeTemplates } from './MemeTemplates'
import { OwnLibrary, ownPrefix, OwnTile } from './OwnLibrary'
import { symbolType } from './symbolType'
import { WorkTemplates } from './WorkTemplates'
import { CloseIcon } from './CloseIcon'
import { LayersPanel } from './LayersPanel'
import type { MenuPosition } from './ContextMenu'

function Tile({ id }: { id: string }) {
  const { onContextMenu, menu } = useFavouriteMenu(id)
  const { editor } = useEditor()
  const name = symbolName(id)
  const [x, y, width, height] = symbolArt(id)?.viewBox ?? [0, 0, 1, 1]
  // Room for lines along the edge, and some air.
  const room = Math.max(width, height) * 0.07
  return (
    <>
      <button
        type="button"
        className="tile"
        aria-label={name}
        title={`${name}. Click to add, or drag it to the canvas. Right-click for favorites.`}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData(symbolType, id)
        }}
        onClick={() => editor.addSymbol(id)}
        onContextMenu={onContextMenu}
      >
        <svg viewBox={`${x - room} ${y - room} ${width + room * 2} ${height + room * 2}`} aria-hidden="true">
          <SymbolArt
            symbol={id}
            {...{ x, y, width, height }}
            stroke="#084A79"
            strokeWidth={Math.max(width, height) / 40}
            fill="#C1D2DE"
          />
        </svg>
      </button>
      {menu}
    </>
  )
}

/** Whatever has been marked as a favourite, whether it came with the app or was saved by the user. */
function Favourites({ matches }: { matches: (text: string) => boolean }) {
  const { favourites } = usePreferences()
  const items = useOwnItems()
  const own = items.filter((item) => favourites.includes(ownPrefix + item.id) && !item.isTemplate && matches(`${item.name} favorites`))
  const symbols = favourites.filter((id) => !id.startsWith(ownPrefix) && symbolArt(id) && matches(`${symbolName(id)} favorites`))
  if (own.length + symbols.length === 0 && !matches('')) return null
  return (
    <details open>
      <summary>Favorites</summary>
      {own.length + symbols.length === 0 && <p className="hint">Right-click anything in the library to keep it here.</p>}
      <div className="tiles">
        {symbols.map((id) => (
          <Tile key={id} id={id} />
        ))}
      </div>
      <div className="own-tiles">
        {own.map((item) => (
          <OwnTile key={item.id} item={item} />
        ))}
      </div>
    </details>
  )
}

const Group = ({ title, ids }: { title: string; ids: readonly string[] }) => (
  <details open>
    <summary>{title}</summary>
    <div className="tiles">
      {ids.map((id) => (
        <Tile key={id} id={id} />
      ))}
    </div>
  </details>
)

function LibraryPanel() {
  const [query, setQuery] = useState('')
  const [affiliation, setAffiliation] = useState<Affiliation>('F')
  const [echelon, setEchelon] = useState<Echelon>('--')
  const found = searchLibrary(query)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (text: string) => words.every((word) => text.toLowerCase().includes(word))
  const military = Object.entries(militaryGroups)
    .map(([title, entries]) => {
      const matches = entries.filter(([name]) =>
        words.every((word) => `${name} ${title} military nato symbol`.toLowerCase().includes(word))
      )
      return { title, ids: matches.map((entry) => militaryId(entry, affiliation, echelon)) }
    })
    .filter(({ ids }) => ids.length > 0)

  return (
    <aside className="library" aria-label="Library">
      <input
        type="search"
        aria-label="Search the library"
        placeholder="Search symbols"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <Favourites matches={matches} />
      <OwnLibrary matches={matches} />
      {categories.map((category) => {
        const ids = found.filter((item) => item.category === category).map((item) => item.id)
        return ids.length > 0 && <Group key={category} title={category} ids={ids} />
      })}
      {military.length > 0 && (
        <>
          <h3>Military symbols</h3>
          <div className="military-options">
            <select aria-label="Side" value={affiliation} onChange={(e) => setAffiliation(e.target.value as Affiliation)}>
              {Object.entries(affiliations).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
            <select aria-label="Unit size" value={echelon} onChange={(e) => setEchelon(e.target.value as Echelon)}>
              {Object.entries(echelons).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          {military.map(({ title, ids }) => (
            <Group key={title} title={title} ids={ids} />
          ))}
        </>
      )}
      <WorkTemplates matches={matches} />
      <MemeTemplates matches={matches} />
      {found.length === 0 && military.length === 0 && <p>Nothing matches “{query}”.</p>}
    </aside>
  )
}

const panels = {
  layers: { name: 'Layers', icon: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5' },
  library: { name: 'Library', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13l3.5 7h-7z' },
  /** Only for shared drawings. */
  comments: { name: 'Comments', icon: 'M4 4h16v12h-9l-5 4v-4H4zM8 8.5h8M8 11.5h5' }
} as const
export type Panel = keyof typeof panels

/** Above the tools. Each opens and closes its panel. */
export function PanelButtons({ panel, onChange }: { panel: Panel | null; onChange: (panel: Panel | null) => void }) {
  const { comments } = useSession().state
  return Object.entries(panels).filter(([value]) => value !== 'comments' || comments).map(([value, { name, icon }]) => (
    <button key={value} type="button" className="panel-button" aria-pressed={panel === value} onMouseDown={(event) => event.preventDefault()} onClick={() => onChange(panel === value ? null : (value as Panel))}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={icon} />
      </svg>
      {name}
    </button>
  ))
}

/** Beside the canvas, on the left. */
export function SidePanel({ panel, onClose, onMenu }: { panel: Panel; onClose: () => void; onMenu: (position: MenuPosition) => void }) {
  const { comments } = useSession().state
  return (
    <div className="side-panel">
      <div className="side-header">
        <h2>{panels[panel].name}</h2>
        <button type="button" aria-label={`Close ${panel}`} title="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      {panel === 'layers' && <LayersPanel onMenu={onMenu} />}
      {panel === 'library' && <LibraryPanel />}
      {panel === 'comments' && comments && <CommentsPanel comments={comments} />}
    </div>
  )
}
