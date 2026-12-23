import { useState } from 'react'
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
import { DetailsPanel } from './DetailsPanel'
import { useFavouriteMenu } from './FavouriteMenu'
import { OwnLibrary, ownPrefix, OwnTile } from './OwnLibrary'
import { symbolType } from './symbolType'
import { LayersPanel } from './LayersPanel'
import type { MenuPosition } from './ContextMenu'

function Tile({ id }: { id: string }) {
  const { onContextMenu, menu } = useFavouriteMenu(id)
  const { editor } = useEditor()
  const name = symbolName(id)
  const [x, y, width, height] = symbolArt(id)?.viewBox ?? [0, 0, 1, 1]
  return (
    <>
      <button
        type="button"
        className="tile"
        aria-label={name}
        title={`${name}. Click to add, or drag it to the canvas. Right-click for favourites.`}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData(symbolType, id)
        }}
        onClick={() => editor.addSymbol(id)}
        onContextMenu={onContextMenu}
      >
        <svg viewBox={`${x} ${y} ${width} ${height}`} aria-hidden="true">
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
  const own = items.filter((item) => favourites.includes(ownPrefix + item.id) && !item.isTemplate && matches(`${item.name} favourites`))
  const symbols = favourites.filter((id) => !id.startsWith(ownPrefix) && symbolArt(id) && matches(`${symbolName(id)} favourites`))
  if (own.length + symbols.length === 0 && !matches('')) return null
  return (
    <details open>
      <summary>Favourites</summary>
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
      {found.length === 0 && military.length === 0 && <p>Nothing matches “{query}”.</p>}
    </aside>
  )
}

const tabs = {
  layers: { label: 'Layers', icon: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5' },
  library: { label: 'Library', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13l3.5 7h-7z' },
  details: { label: 'Details', icon: 'M4 6h10M18 6h2M4 12h3M11 12h9M4 18h8M16 18h4M16 4v4M9 10v4M14 16v4' }
} as const

const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
)

/** The left side of the window: a strip of buttons, each opening a panel beside it. */
export function SidePanel({ onMenu }: { onMenu: (position: MenuPosition) => void }) {
  const [tab, setTab] = useState<keyof typeof tabs | null>(null)
  return (
    <div className="side">
      <div className="tabs" role="tablist" aria-orientation="vertical">
        {Object.entries(tabs).map(([value, { label, icon }]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            title={tab === value ? `Close ${label.toLowerCase()}` : label}
            onClick={() => setTab(tab === value ? null : (value as keyof typeof tabs))}
          >
            <Icon path={icon} />
            {label}
          </button>
        ))}
      </div>
      {tab && (
        <div className="side-panel">
          <div className="side-header">
            <h2>{tabs[tab].label}</h2>
            <button type="button" aria-label="Collapse the side panel" title="Collapse" onClick={() => setTab(null)}>
              <Icon path="M15 5l-7 7 7 7" />
            </button>
          </div>
          {tab === 'layers' && <LayersPanel onMenu={onMenu} />}
          {tab === 'library' && <LibraryPanel />}
          {tab === 'details' && <DetailsPanel />}
        </div>
      )}
    </div>
  )
}
