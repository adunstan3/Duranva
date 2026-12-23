import { useState } from 'react'

/** Shows the zoom for a moment each time it changes. */
export function ZoomIndicator({ zoom }: { zoom: number }) {
  const [last, setLast] = useState({ zoom, changes: 0 })
  if (last.zoom !== zoom) setLast({ zoom, changes: last.changes + 1 })
  if (last.changes === 0) return null
  // A new key starts the fading again.
  return (
    <div key={last.changes} className="zoom-indicator" role="status" aria-label="Zoom">
      {Math.round(zoom * 100)}%
    </div>
  )
}
