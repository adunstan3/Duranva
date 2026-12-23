import theme from '@branding/durandal-theme.json'
import { getPreferences, onPreferencesChanged } from './editor/preferences'

export const themePalette = theme.palette.map(({ name, hex }) => ({ name, hex }))

/** Publishes the Durandal theme as CSS variables, e.g. `topBar` becomes `--topBar`. */
export function applyTheme(root: HTMLElement): void {
  root.style.setProperty('--font-heading', `'${theme.fonts.heading}', sans-serif`)
  root.style.setProperty('--font-body', `'${theme.fonts.body}', sans-serif`)
  const colour = () => {
    const { dark } = getPreferences()
    const colours = dark ? theme.uiDark : theme.ui
    for (const [name, value] of Object.entries(colours)) root.style.setProperty(`--${name}`, value)
    root.dataset.theme = dark ? 'dark' : 'light'
    // Also darkens the parts that Windows draws, such as scroll bars and lists.
    root.style.colorScheme = dark ? 'dark' : 'light'
    void window.duranva.setTitleBarColours(colours.topBar, colours.topBarText)
  }
  colour()
  onPreferencesChanged(colour)
}
