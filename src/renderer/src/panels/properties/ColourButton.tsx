import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { themePalette } from '../../theme'
import { useSession } from '../../document/useSession'
import { usePopover } from '../usePopover'
import { ColourPicker } from './ColourPicker'
import { LiveInput } from './LiveInput'
import { pickColour } from './pickColour'
import { forgetColour, isHex, saveColour, useSavedColours } from './savedColours'

const standard = [
  ['Red', '#D32F2F'],
  ['Orange', '#F57C00'],
  ['Yellow', '#FBC02D'],
  ['Green', '#388E3C'],
  ['Teal', '#00897B'],
  ['Cyan', '#29B6F6'],
  ['Purple', '#7B1FA2'],
  ['Pink', '#D81B60'],
  ['Brown', '#6D4C41'],
  ['Grey', '#757575']
].map(([name, hex]) => ({ name: name!, hex: hex! }))

function Swatch({ colour }: { colour: string }) {
  const none = colour === 'transparent'
  return <span className={none ? 'swatch none' : 'swatch'} style={{ '--swatch': colour } as CSSProperties} />
}

interface Props {
  label: string
  value: string
  allowNone?: boolean
  onPreview: (colour: string) => void
  onCommit: (colour: string) => void
}

export function ColourButton({ label, value, allowNone, onPreview, onCommit }: Props) {
  const { open, setOpen, root } = usePopover()
  const { session } = useSession()
  const saved = useSavedColours()
  const hex = isHex(value) ? value : '#FFFFFF'
  const [showsPicker, setShowsPicker] = useState(false)
  const [isPicking, setIsPicking] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  // Near the right edge of the window, the menu moves left until all of it shows.
  useLayoutEffect(() => {
    if (!panel.current) return
    const { style } = panel.current
    style.translate = ''
    const beyond = panel.current.getBoundingClientRect().right - (window.innerWidth - 12)
    if (beyond > 0) style.translate = `${-beyond}px`
  })
  const dropper = () => {
    setIsPicking(true)
    pickColour(panel.current!)
      .then((colour) => colour && onCommit(colour), session.report)
      .finally(() => setIsPicking(false))
  }

  const swatches = (colours: readonly { name: string; hex: string }[], onRemove?: (hex: string) => void) => (
    <div className="swatches">
      {colours.map(({ name, hex }) => (
        <button
          key={hex}
          type="button"
          aria-label={name}
          title={onRemove ? `${name} (right-click to remove)` : name}
          onClick={() => onCommit(hex)}
          onContextMenu={() => onRemove?.(hex)}
        >
          <Swatch colour={hex} />
        </button>
      ))}
    </div>
  )

  return (
    <div className="colour popover-root" ref={root}>
      <button type="button" aria-label={label} aria-expanded={open} title={label} onClick={() => setOpen(!open)}>
        <span className="caption">{label}</span>
        <Swatch colour={value} />
      </button>
      {open && (
        <div ref={panel} className="popover colour-popover" role="dialog" aria-label={`${label} colour`}>
          <h3>Durandal</h3>
          {swatches(allowNone ? [...themePalette, { name: 'No colour', hex: 'transparent' }] : themePalette)}
          <h3>Standard</h3>
          {swatches(standard)}
          {saved.length > 0 && <h3>My colours</h3>}
          {saved.length > 0 && swatches(saved.map((colour) => ({ name: colour, hex: colour })), forgetColour)}
          {showsPicker && <ColourPicker value={hex} isPicking={isPicking} onDropper={dropper} onPreview={onPreview} onCommit={onCommit} />}
          <div className="custom-colour">
            <button
              type="button"
              className="rainbow"
              aria-label="Pick a colour"
              aria-expanded={showsPicker}
              title="Pick any colour"
              onClick={() => setShowsPicker(!showsPicker)}
            />
            <LiveInput
              type="text"
              aria-label="Hex colour"
              value={hex}
              onCommit={(text) => {
                const typed = `#${text.trim().replace(/^#/, '')}`
                if (isHex(typed)) onCommit(typed.toUpperCase())
              }}
            />
            <button type="button" aria-label="Save to My colours" title="Save to My colours" onClick={() => saveColour(hex)}>
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
