import { useEffect, useMemo, useState } from 'react'
import { useSession } from '../document/useSession'
import { changePreferences, usePreferences } from '../editor/preferences'
import { useEditor } from '../editor/useEditor'
import { elementsInOrder } from '../scene/model'
import { loadChecker, type Checker } from '../spelling/checker'
import { collectWords, isOwnWord, ownWords, parseWords } from '../spelling/words'
import { CloseIcon } from './CloseIcon'

/** Goes through the words that aren't in the dictionary. The drawing stays usable while it's open. */
export function SpellingPanel() {
  const { editor, state } = useEditor()
  const { session } = useSession()
  const { words: own } = usePreferences()
  const [checker, setChecker] = useState<Checker | null>(null)
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set())
  const [ownText, setOwnText] = useState<string | null>(null)
  const { scene } = state

  useEffect(() => {
    void loadChecker().then(setChecker, session.report)
  }, [session])

  const words = useMemo(() => collectWords(elementsInOrder(scene)), [scene])
  const wrong = useMemo(() => {
    const known = ownWords(own)
    return checker ? [...words.keys()].filter((word) => !skipped.has(word) && !isOwnWord(word, known) && !checker.isCorrect(word)) : []
  }, [checker, words, own, skipped])
  const word = wrong[0]
  const first = word && words.get(word)![0]

  // Only when moving on to another word, so that the user can look around in between.
  useEffect(() => {
    if (first && word) editor.reveal(first)
  }, [word])

  const close = () => {
    editor.openDialog(null)
    document.querySelector<SVGSVGElement>('.canvas')?.focus({ preventScroll: true })
  }
  const skip = (done: string) => setSkipped((all) => new Set(all).add(done))
  const change = (from: string, to: string) => {
    const { locked } = editor.replaceText(words.get(from)!, from, to, { matchCase: true, wholeWords: true })
    // What the user typed is what they meant, even if the dictionary doesn't have it.
    setSkipped((all) => new Set([...all, from, to]))
    if (locked > 0) session.tell(`“${from}” is also in locked objects, which were left as they were.`)
  }

  return (
    <section
      className="spelling-panel floating"
      role="dialog"
      aria-label="Spelling"
      onKeyDown={(event) => event.key === 'Escape' && close()}
    >
      <header>
        <b role="status">{!checker ? 'Reading the dictionary…' : word ? `${wrong.length} to check` : 'No spelling mistakes found'}</b>
        <button type="button" className="close" aria-label="Close" onClick={close}>
          <CloseIcon />
        </button>
      </header>
      {checker && word && (
        <Word
          key={word}
          word={word}
          checker={checker}
          count={words.get(word)!.length}
          onChange={(to) => change(word, to)}
          onSkip={() => skip(word)}
          onAdd={() => changePreferences({ words: [...own, word] })}
        />
      )}
      <details onToggle={(event) => setOwnText(event.currentTarget.open ? own.join('\n') : null)}>
        <summary>My dictionary ({own.length})</summary>
        {ownText !== null && (
          <>
            <textarea
              aria-label="My dictionary"
              rows={6}
              placeholder="One word or acronym on each line"
              value={ownText}
              onChange={(event) => setOwnText(event.target.value)}
              onBlur={() => changePreferences({ words: parseWords(ownText) })}
            />
            <p className="hint">Copy this list to share it with somebody else.</p>
          </>
        )}
      </details>
    </section>
  )
}

interface WordProps {
  word: string
  checker: Checker
  count: number
  onChange: (to: string) => void
  onSkip: () => void
  onAdd: () => void
}

function Word({ word, checker, count, onChange, onSkip, onAdd }: WordProps) {
  const suggestions = useMemo(() => checker.suggest(word), [checker, word])
  const [text, setText] = useState(suggestions[0] ?? word)
  const isReady = text.trim() !== '' && text.trim() !== word
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (isReady) onChange(text.trim())
      }}
    >
      <p>
        <strong>{word}</strong> {count > 1 && <span className="hint">in {count} objects</span>}
      </p>
      {suggestions.length > 0 && (
        <div className="suggestions" role="group" aria-label="Suggestions">
          {suggestions.map((suggestion) => (
            <button key={suggestion} type="button" aria-pressed={text === suggestion} onClick={() => setText(suggestion)}>
              {suggestion}
            </button>
          ))}
        </div>
      )}
      <input type="text" aria-label="Change to" value={text} onChange={(event) => setText(event.target.value)} />
      <div className="buttons">
        <button type="submit" className="primary" disabled={!isReady}>
          Change
        </button>
        <button type="button" onClick={onSkip}>
          Skip
        </button>
        <button type="button" onClick={onAdd}>
          Add to dictionary
        </button>
      </div>
    </form>
  )
}
