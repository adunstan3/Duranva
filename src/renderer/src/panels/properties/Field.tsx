import type { ReactNode } from 'react'

/** Controls in a row with their name above, so that everything in the bar lines up. */
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="field">
    <span className="caption">{label}</span>
    <div className="field-row">{children}</div>
  </div>
)
