import { useEffect, useState } from 'react'
import logo from '@branding/durandal-d-white.svg'

export function App() {
  const [version, setVersion] = useState('')

  useEffect(() => {
    void window.duranva.getVersion().then(setVersion)
  }, [])

  return (
    <div className="app">
      <header className="top-bar">
        <img className="logo" src={logo} alt="Durandal" />
        <h1>Duranva</h1>
        {version && <span className="version">v{version}</span>}
      </header>
      <aside className="layers" aria-label="Layers">
        <h2>Layers</h2>
        <p>Nothing on the canvas yet.</p>
      </aside>
      <main className="workspace" aria-label="Canvas" />
    </div>
  )
}
