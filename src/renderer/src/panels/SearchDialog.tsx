import { useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from '../document/useSession'
import { allCommands, shortcutOf } from '../editor/commands'
import { useEditor } from '../editor/useEditor'
import { libraryItems } from '../library/library'
import { militaryGroups, militaryId } from '../library/military'
import { workElements, workTemplates } from '../library/workTemplates'
import { useOwnItems } from '../library/ownItems'
import { elementsInOrder } from '../scene/model'
import { isHidden } from '../scene/tree'
import { rank } from './search'

interface Result {
  readonly key: string
  readonly name: string
  readonly hint: string
  readonly extra?: string
  readonly run: () => void
}

const maximumResults = 40

/** Finds any action, object or library item by name. */
export function SearchDialog() {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const { scene } = state
  const ownItems = useOwnItems()
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState(0)
  const root = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const close = () => editor.openDialog(null)
  useEffect(() => root.current!.showModal(), [])

  const everything = useMemo((): Result[] => {
    const commands = allCommands
      .filter((command) => command.label !== 'Search for anything' && command.isAvailable(editor))
      .map((command) => ({
        key: `command ${command.label}`,
        name: command.label,
        hint: shortcutOf(command) ?? 'Action',
        run: () => command.run(editor, session)
      }))
    const objects = elementsInOrder(scene)
      .filter((element) => !isHidden(scene, element.id))
      .map(({ id, name, text, cells }) => ({
        key: `object ${id}`,
        name: text.trim().split('\n')[0] || name,
        extra: `${name} ${text} ${cells.flat().join(' ')}`,
        hint: 'On the canvas',
        run: () => editor.reveal(id)
      }))
    const own = ownItems
      .filter((item) => !item.isTemplate)
      .map((item) => ({
        key: `own ${item.id}`,
        name: item.name,
        hint: 'Add from my library',
        run: () => editor.addCopies(elementsInOrder(item.scene))
      }))
    const templates = workTemplates.map((template) => ({
      key: `template ${template.id}`,
      name: template.name,
      extra: `${template.keywords} template`,
      hint: 'Add a template',
      run: () => editor.addCopies(workElements(template), undefined, false)
    }))
    const symbols = libraryItems.map(({ id, name, category, keywords }) => ({
      key: `library ${id}`,
      name,
      extra: `${category} ${keywords ?? ''}`,
      hint: 'Add from the library',
      run: () => editor.addSymbol(id)
    }))
    const military = Object.values(militaryGroups).flatMap((entries) =>
      entries.map((entry) => {
        const id = militaryId(entry, 'F', '--')
        return { key: `military ${id}`, name: entry[0], extra: 'military nato symbol', hint: 'Add a friendly symbol', run: () => editor.addSymbol(id) }
      })
    )
    return [...commands, ...objects, ...own, ...templates, ...symbols, ...military]
  }, [editor, session, scene, ownItems])

  const results = useMemo(() => {
    if (!query.trim()) return everything.filter(({ key }) => key.startsWith('command')).slice(0, maximumResults)
    return everything
      .flatMap((result) => {
        const score = rank(query, result.name, result.extra)
        return score === null ? [] : [{ result, score }]
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, maximumResults)
      .map(({ result }) => result)
  }, [everything, query])

  const current = Math.min(chosen, results.length - 1)
  useEffect(() => {
    // Scrolling returns a promise, which mustn't be handed to React.
    void list.current!.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const pick = (result: Result | undefined) => {
    if (!result) return
    close()
    // Waits for the window to close, so that copying and the like act on the canvas.
    setTimeout(() => {
      document.querySelector<SVGSVGElement>('.canvas')?.focus({ preventScroll: true })
      result.run()
    })
  }

  return (
    <dialog
      ref={root}
      className="search-dialog"
      aria-label="Search"
      onClose={close}
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      <input
        type="text"
        role="combobox"
        aria-label="Search for anything"
        aria-expanded
        aria-controls="search-results"
        aria-activedescendant={results.length > 0 ? `result-${current}` : undefined}
        placeholder="Search actions, objects and symbols"
        autoFocus
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setChosen(0)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') setChosen(Math.min(results.length - 1, current + 1))
          else if (event.key === 'ArrowUp') setChosen(Math.max(0, current - 1))
          else if (event.key === 'Enter') pick(results[current])
          else return
          event.preventDefault()
        }}
      />
      <ul ref={list} id="search-results" role="listbox" aria-label="Results">
        {results.map((result, i) => (
          <li
            key={result.key}
            id={`result-${i}`}
            role="option"
            aria-selected={i === current}
            onPointerMove={() => setChosen(i)}
            onClick={() => pick(result)}
          >
            <span>{result.name}</span>
            <small>{result.hint}</small>
          </li>
        ))}
        {results.length === 0 && <li aria-disabled="true">Nothing matches “{query}”.</li>}
      </ul>
    </dialog>
  )
}
