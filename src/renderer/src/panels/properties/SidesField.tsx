import { maximumSides, minimumSides } from '../../scene/outline'
import { Field } from './Field'
import { LiveInput } from './LiveInput'

/** The number of sides of a polygon, with buttons for one more or fewer. */
export function SidesField({ sides, onChange }: { sides: number; onChange: (sides: number) => void }) {
  const step = (label: string, icon: string, next: number) => (
    <button type="button" aria-label={label} title={label} disabled={next < minimumSides || next > maximumSides} onClick={() => onChange(next)}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={icon} />
      </svg>
    </button>
  )
  return (
    <div className="sides" role="group" aria-label="Number of sides">
      <Field label="Sides">
        {step('Fewer sides', 'M5 12h14', sides - 1)}
        <LiveInput
          type="number"
          aria-label="Sides"
          min={minimumSides}
          max={maximumSides}
          value={String(sides)}
          onCommit={(text) => {
            const value = Math.round(Number(text))
            if (text.trim() !== '' && Number.isFinite(value)) onChange(Math.min(maximumSides, Math.max(minimumSides, value)))
          }}
        />
        {step('More sides', 'M5 12h14M12 5v14', sides + 1)}
      </Field>
    </div>
  )
}
