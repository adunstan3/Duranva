import '@fontsource/raleway/500.css'
import '@fontsource/raleway/600.css'
import '@fontsource/space-grotesk/500.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'
import { applyTheme } from './theme'

applyTheme(document.documentElement)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
