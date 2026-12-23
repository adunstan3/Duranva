import theme from '@branding/durandal-theme.json'
import { getPreferences, onPreferencesChanged } from './editor/preferences'

export const themePalette = theme.palette.map(({ name, hex }) => ({ name, hex }))

/** Publishes the Durandal theme as CSS variables, e.g. `topBar` becomes `--topBar`. */
export function applyTheme(root: HTMLElement): void {
  root.style.setProperty('--font-heading', `'${theme.fonts.heading}', sans-serif`)
  root.style.setProperty('--font-body', `'${theme.fonts.body}', sans-serif`)
  const colour = () => {
    const { dark } = getPreferences()
    for (const [name, value] of Object.entries(dark ? theme.uiDark : theme.ui)) root.style.setProperty(`--${name}`, value)
    root.dataset.theme = dark ? 'dark' : 'light'
    // Also darkens the parts that Windows draws, such as scroll bars and lists.
    root.style.colorScheme = dark ? 'dark' : 'light'
  }
  colour()
  onPreferencesChanged(colour)
}
