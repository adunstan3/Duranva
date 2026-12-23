import { useState, type PointerEvent } from 'react'
import { toHex, toHsv, type Hsv } from './hsv'
import { LiveInput } from './LiveInput'

interface Props {
  /** Such as `#084A79`. */
  value: string
  isPicking: boolean
  onDropper: () => void
  onPreview: (colour: string) => void
  onCommit: (colour: string) => void
}

const keys: Record<string, readonly [s: number, v: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
const limit = (value: number) => Math.min(1, Math.max(0, value))

/** A field of shades with a strip of hues under it, and a dropper that takes a colour from the window. */
export function ColourPicker({ value, isPicking, onDropper, onPreview, onCommit }: Props) {
  // Greys have no hue, so the one that was picked has to be remembered.
  const [picked, setPicked] = useState<Hsv>(() => toHsv(value))
  const colour = toHex(picked) === value.toUpperCase() ? picked : toHsv(value)
  const change = (next: Hsv, isDone: boolean) => {
    setPicked(next)
    ;(isDone ? onCommit : onPreview)(toHex(next))
  }
  const shadeAt = (event: PointerEvent): Hsv => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    return { h: colour.h, s: limit((event.clientX - left) / width), v: 1 - limit((event.clientY - top) / height) }
  }
  return (
    <div className="spectrum">
      <div
        className="shades"
        role="slider"
        tabIndex={0}
        aria-label="Shade"
        aria-valuenow={Math.round(colour.v * 100)}
        aria-valuetext={value}
        style={{ backgroundColor: `hsl(${colour.h} 100% 50%)` }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          change(shadeAt(event), false)
        }}
        onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && change(shadeAt(event), false)}
        onPointerUp={(event) => change(shadeAt(event), true)}
        onKeyDown={(event) => {
          const step = keys[event.key]
          if (!step) return
          event.preventDefault()
          event.stopPropagation()
          change({ h: colour.h, s: limit(colour.s + step[0] * 0.02), v: limit(colour.v + step[1] * 0.02) }, true)
        }}
      >
        <span style={{ left: `${colour.s * 100}%`, top: `${(1 - colour.v) * 100}%`, background: value }} />
      </div>
      <div className="hues">
        <button type="button" aria-label="Dropper" aria-pressed={isPicking} title="Take a colour from the window" onClick={onDropper}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {/* Drawn upright, so that the bulb, the collar and the tube are exactly in line. */}
            <path d="M9.5 6.5V3a2.5 2.5 0 0 1 5 0v3.5M7 6.5h10M9.5 6.5v12l2.5 4.5 2.5-4.5v-12" transform="rotate(45 12 12)" />
          </svg>
        </button>
        <LiveInput
          type="range"
          aria-label="Hue"
          min={0}
          max={359}
          value={String(Math.round(colour.h))}
          onPreview={(h) => change({ ...colour, h: Number(h) }, false)}
          onCommit={(h) => change({ ...colour, h: Number(h) }, true)}
        />
      </div>
    </div>
  )
}
