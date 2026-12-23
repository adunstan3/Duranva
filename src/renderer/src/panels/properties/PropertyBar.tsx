import type { ReactNode } from 'react'
import { isPenTool } from '../../canvas/pen'
import { changePreferences, usePreferences } from '../../editor/preferences'
import { useEditor } from '../../editor/useEditor'
import { pageFormats, type ArrowHead, type ArrowRoute, type LinkType, type ElementPatch, type ElementStyle, type SceneElement } from '../../scene/model'
import { canRecolour } from '../../library/library'
import { resetCrop } from '../../images/crop'
import { linkStyles } from '../../arrows/links'
import { maximumRings, maximumStarDepth } from '../../scene/outline'
import { fontFamilies } from '../../text/fonts'
import { Toolbar } from '../Toolbar'
import { UndoButtons } from '../UndoButtons'
import { AlignButton } from './AlignButton'
import { ColourButton } from './ColourButton'
import { Field } from './Field'
import { LiveInput } from './LiveInput'
import { PenProperties } from './PenProperties'
import { endPreview, linkPreview, PreviewSelect, routePreview, startPreview } from './PreviewSelect'
import { SidesField } from './SidesField'

const icon = (path: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
)

const alignments: { value: ElementStyle['align']; label: string; icon: ReactNode }[] = [
  { value: 'left', label: 'Align left', icon: icon('M4 6h16M4 11h10M4 16h13') },
  { value: 'center', label: 'Align centre', icon: icon('M4 6h16M7 11h10M5 16h14') },
  { value: 'right', label: 'Align right', icon: icon('M4 6h16M10 11h10M7 16h13') }
]

const lists: { value: ElementStyle['list']; label: string; icon: ReactNode }[] = [
  { value: 'bullet', label: 'Bullet list', icon: icon('M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01') },
  { value: 'number', label: 'Numbered list', icon: icon('M10 6h10M10 12h10M10 18h10M4 4.5l1.5-1V9M3.5 14.5c1-1.5 3-.5 2 1L3.5 19H6') }
]

const headNames: Record<ArrowHead, string> = {
  none: 'No head',
  triangle: 'Arrow',
  open: 'Open arrow',
  circle: 'Dot',
  bar: 'Bar'
}
const linkNames = Object.fromEntries(Object.entries(linkStyles).map(([link, { name }]) => [link, name])) as Record<LinkType, string>
const routeNames: Record<ArrowRoute, string> = { straight: 'Straight', elbow: 'Square corners', curved: 'Curved' }

function parseNumber(text: string, minimum: number, maximum: number): number | null {
  const value = Number(text)
  return text.trim() === '' || !Number.isFinite(value) ? null : Math.min(maximum, Math.max(minimum, value))
}

const canHoldText = ({ kind, equation }: SceneElement) => !equation && kind !== 'image' && kind !== 'section'

const backToTyping = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('.text-editor')?.focus())

/** The tools or, while something is selected, its style. With several elements, it shows the front one and changes all. */
export function PropertyBar() {
  const { editor, state } = useEditor()
  const { editing } = state
  const { sides } = usePreferences()
  const elements = editing ? [editing.element] : editor.selectedElements()
  const front = elements.at(-1)
  if (!front || state.tool !== 'select') {
    return (
      <div className="properties">
        <Toolbar />
        {isPenTool(state.tool) && (
          <>
            <span className="divider" />
            <PenProperties tool={state.tool} />
          </>
        )}
        {state.tool === 'table' && (
          <>
            <span className="divider" />
            <span className="hint">Drag to draw a table, or press Ctrl+V to paste one from Excel.</span>
          </>
        )}
        {state.tool === 'polygon' && (
          <>
            <span className="divider" />
            <SidesField sides={sides} onChange={(next) => changePreferences({ sides: next })} />
          </>
        )}
      </div>
    )
  }

  // While typing, only the text matters. A shape without words has no use for text settings.
  const showsText = !!editing || elements.some((e) => e.kind === 'text' || e.kind === 'table' || (canHoldText(e) && e.text.trim() !== ''))
  const showsShape = !editing
  const hasShapes = elements.some((e) => e.kind !== 'arrow')
  const hasFill = elements.some((e) => e.kind !== 'arrow' && !e.isHighlight)
  const hasColours = elements.some((e) => e.kind !== 'symbol' || canRecolour(e.symbol))
  const { scale } = state.scene.settings
  const shown = { ...front, ...state.preview[front.id] }
  const preview = (patch: ElementPatch) => editor.styleSelection(patch, true)
  const commit = (patch: ElementPatch) => {
    editor.styleSelection(patch)
    // Carry on typing after choosing from a list or moving a slider.
    if (editing && document.activeElement?.matches('select, input[type=range]')) backToTyping()
  }

  const numberField = (
    label: string,
    key: 'strokeWidth' | 'cornerRadius' | 'fontSize' | 'rotation' | 'beamwidth' | 'rings',
    minimum: number,
    maximum: number
  ) => (
    <label className="field" title={label}>
      <span className="caption">{label}</span>
      <LiveInput
        type="number"
        aria-label={label}
        min={minimum}
        max={maximum}
        className={key === 'rotation' ? 'wide' : undefined}
        value={String(Math.round(shown[key] * 10) / 10)}
        onCommit={(text) => {
          const value = parseNumber(text, minimum, maximum)
          if (value !== null) commit({ [key]: key === 'rings' ? Math.round(value) : value })
        }}
      />
    </label>
  )

  const toggle = (label: string, key: 'bold' | 'italic' | 'underline' | 'strikethrough', content: ReactNode) => (
    <button type="button" aria-label={label} title={label} aria-pressed={shown[key]} onClick={() => commit({ [key]: !shown[key] })}>
      {content}
    </button>
  )

  return (
    <div
      className="properties"
      role="toolbar"
      aria-label="Properties"
      // While typing, buttons leave the cursor in the text. Fields and lists need the focus themselves.
      onMouseDown={(event) => editing && !(event.target as Element).closest('input, select') && event.preventDefault()}
      onBlur={({ relatedTarget }) => {
        if (!editing) return
        if (!relatedTarget) backToTyping()
        else if (!relatedTarget.closest('.properties, .text-editor')) editor.finishEditing()
      }}
    >
      <UndoButtons />
      <button
        type="button"
        aria-label="Back to the tools"
        title="Back to the tools (Escape)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          editor.finishEditing()
          editor.select([])
        }}
      >
        {icon('M15 5l-7 7 7 7')}
      </button>
      <span className="divider" />
      {showsShape && (
        <>
          {elements.length === 1 && shown.equation && (
            <>
              <button type="button" onClick={() => editor.startEditing(shown.id)}>
                Edit equation
              </button>
              <span className="divider" />
            </>
          )}
          {shown.kind === 'polygon' && (
            <>
              <SidesField sides={shown.sides} onChange={(next) => commit({ sides: next })} />
              <span className="divider" />
            </>
          )}
          {hasColours && (
            <>
              {hasFill && (
                <ColourButton
                  label="Fill"
                  value={shown.fill}
                  allowNone
                  onPreview={(fill) => preview({ fill })}
                  onCommit={(fill) => commit({ fill })}
                />
              )}
              <ColourButton
                label={hasFill ? 'Border' : 'Line'}
                value={shown.stroke}
                onPreview={(stroke) => preview({ stroke })}
                // Choosing a border colour for something without a border should show one.
                onCommit={(stroke) => commit(shown.strokeWidth === 0 ? { stroke, strokeWidth: 2 } : { stroke })}
              />
              {numberField('Width', 'strokeWidth', 0, 100)}
              <Field label="Style">
                <select
                  aria-label="Border style"
                  value={shown.strokeStyle}
                  onChange={(event) => commit({ strokeStyle: event.target.value as ElementStyle['strokeStyle'] })}
                >
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="dotted">Dotted</option>
                </select>
              </Field>
            </>
          )}
          {elements.some((e) => e.kind === 'arrow') && (
            <>
              <PreviewSelect
                label="Link"
                name="Link type"
                value={shown.link}
                names={linkNames}
                preview={linkPreview}
                onChange={(link) => commit({ link, ...linkStyles[link].style })}
              />
              <PreviewSelect label="Start" value={shown.startHead} names={headNames} preview={startPreview} onChange={(startHead) => commit({ startHead })} />
              <PreviewSelect label="Route" value={shown.route} names={routeNames} preview={routePreview} onChange={(route) => commit({ route })} />
              <PreviewSelect label="End" value={shown.endHead} names={headNames} preview={endPreview} onChange={(endHead) => commit({ endHead })} />
            </>
          )}
          {elements.some((e) => e.kind === 'rectangle' || e.kind === 'image') && numberField('Corners', 'cornerRadius', 0, 1000)}
          {elements.every((e) => e.kind === 'coverage') && (
            <>
              <label className="field" title="How far it reaches from the antenna">
                <span className="caption">Range{scale && ` (${scale.unit})`}</span>
                <LiveInput
                  type="number"
                  aria-label="Range"
                  min={0}
                  step="any"
                  value={String(scale ? Number(((shown.width / 2) * scale.perPixel).toPrecision(5)) : Math.round(shown.width / 2))}
                  onCommit={(text) => {
                    const value = parseNumber(text, 0, Infinity)
                    if (value === null) return
                    const range = Math.min(1_000_000, Math.max(1, scale ? value / scale.perPixel : value))
                    editor.changeSelection((e) => ({
                      x: e.x + e.width / 2 - range,
                      y: e.y + e.height / 2 - range,
                      width: range * 2,
                      height: range * 2
                    }))
                  }}
                />
              </label>
              {numberField('Beam °', 'beamwidth', 1, 360)}
              {numberField('Rings', 'rings', 1, maximumRings)}
              <Field label="Pattern">
                <button
                  type="button"
                  aria-pressed={shown.pattern === 'hatched'}
                  onClick={() => commit({ pattern: shown.pattern === 'hatched' ? 'plain' : 'hatched' })}
                >
                  Hatched
                </button>
              </Field>
            </>
          )}
          {elements.some((e) => e.kind === 'polygon') && (
            <>
              <label className="field" title="Star: pulls every second corner inwards">
                <span className="caption">Star</span>
                <LiveInput
                  type="range"
                  aria-label="Star"
                  min={0}
                  max={maximumStarDepth * 100}
                  value={String(Math.round(shown.starDepth * 100))}
                  onPreview={(value) => preview({ starDepth: Number(value) / 100 })}
                  onCommit={(value) => commit({ starDepth: Number(value) / 100 })}
                />
              </label>
            </>
          )}
          <label className="field" title="Opacity">
            <span className="caption">Opacity {Math.round(shown.opacity * 100)}%</span>
            <LiveInput
              type="range"
              aria-label="Opacity"
              min={0}
              max={100}
              value={String(Math.round(shown.opacity * 100))}
              onPreview={(value) => preview({ opacity: Number(value) / 100 })}
              onCommit={(value) => commit({ opacity: Number(value) / 100 })}
            />
          </label>
          {hasShapes && elements.every((e) => e.kind !== 'section') && numberField(elements.every((e) => e.kind === 'coverage') ? 'Direction' : 'Rotation', 'rotation', 0, 359.9)}
          {front.kind === 'image' && elements.length === 1 && (
            <Field label="Picture">
              <button type="button" aria-pressed={state.cropping === front.id} onClick={() => editor.toggleCropping(front.id)}>
                Crop
              </button>
              <button
                type="button"
                disabled={front.crop.width === 1 && front.crop.height === 1}
                onClick={() => commit(resetCrop(front))}
              >
                Uncrop
              </button>
            </Field>
          )}
          {front.kind === 'section' && elements.length === 1 && (
            <Field label="Section size">
              <select
                aria-label="Section size"
                value={front.format}
                onChange={(event) => {
                  const format = event.target.value as SceneElement['format']
                  const size = format === 'free' ? null : pageFormats[format]
                  commit({ format, ...(size && { width: size.width, height: size.height }) })
                }}
              >
                <option value="free">Custom</option>
                {Object.entries(pageFormats).map(([format, { label }]) => (
                  <option key={format} value={format}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <AlignButton />
        </>
      )}
      {showsText && (
        <>
          {showsShape && <span className="divider" />}
          <Field label="Font">
            <select aria-label="Font" value={shown.fontFamily} onChange={(event) => commit({ fontFamily: event.target.value })}>
              {fontFamilies.map((family) => (
                <option key={family}>{family}</option>
              ))}
            </select>
          </Field>
          {numberField('Size', 'fontSize', 1, 1000)}
          <ColourButton
            label="Text"
            value={shown.textColor}
            onPreview={(textColor) => preview({ textColor })}
            onCommit={(textColor) => commit({ textColor })}
          />
          <Field label="Style">
            {toggle('Bold', 'bold', <b>B</b>)}
            {toggle('Italic', 'italic', <i>I</i>)}
            {toggle('Underline', 'underline', <u>U</u>)}
            {toggle('Strikethrough', 'strikethrough', <s>S</s>)}
          </Field>
          <Field label="Align">
            {alignments.map(({ value, label, icon }) => (
              <button
                key={value}
                type="button"
                aria-label={label}
                title={label}
                aria-pressed={shown.align === value}
                onClick={() => commit({ align: value })}
              >
                {icon}
              </button>
            ))}
          </Field>
          {elements.some((e) => e.kind !== 'table') && (
            <Field label="List">
              {lists.map(({ value, label, icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-pressed={shown.list === value}
                  onClick={() => commit({ list: shown.list === value ? 'none' : value })}
                >
                  {icon}
                </button>
              ))}
            </Field>
          )}
          {elements.some((e) => e.kind !== 'arrow' && e.kind !== 'section' && e.kind !== 'symbol' && e.kind !== 'coverage') && (
            <Field label="Position">
              <select
                aria-label="Vertical position"
                value={shown.verticalAlign}
                onChange={(event) => commit({ verticalAlign: event.target.value as ElementStyle['verticalAlign'] })}
              >
                <option value="top">Top</option>
                <option value="middle">Middle</option>
                <option value="bottom">Bottom</option>
              </select>
            </Field>
          )}
        </>
      )}
    </div>
  )
}
