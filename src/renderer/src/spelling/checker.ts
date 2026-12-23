export interface Checker {
  isCorrect(word: string): boolean
  suggest(word: string): string[]
}

const plain = (word: string) => word.replaceAll('’', "'")

let checker: Promise<Checker> | null = null

/** The dictionary comes with the app, and is only read once somebody checks their spelling. */
export function loadChecker(): Promise<Checker> {
  checker ??= Promise.all([
    import('nspell'),
    import('../../../../node_modules/dictionary-en/index.aff?raw'),
    import('../../../../node_modules/dictionary-en/index.dic?raw')
  ]).then(([{ default: nspell }, aff, dic]) => {
    const dictionary = nspell(aff.default, dic.default)
    const known = new Map<string, boolean>()
    return {
      isCorrect: (word) => {
        const result = known.get(word) ?? dictionary.correct(plain(word))
        known.set(word, result)
        return result
      },
      suggest: (word) => dictionary.suggest(plain(word)).slice(0, 5)
    }
  })
  return checker
}
