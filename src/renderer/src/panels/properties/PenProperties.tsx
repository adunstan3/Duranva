import type { PenTool } from '../../canvas/pen'
import { changePreferences, usePreferences, type Pen } from '../../editor/preferences'
import { ColourButton } from './ColourButton'
import { LiveInput } from './LiveInput'

/** The colour and width of the next stroke. */
export function PenProperties({ tool }: { tool: PenTool }) {
  const pen = usePreferences()[tool]
  const change = (patch: Partial<Pen>) => changePreferences({ [tool]: { ...pen, ...patch } })
  return (
    <div className="pen-properties" role="toolbar" aria-label="Properties">
      <ColourButton label="Colour" value={pen.stroke} onPreview={(stroke) => change({ stroke })} onCommit={(stroke) => change({ stroke })} />
      <label className="field" title="Width">
        <span className="caption">Width</span>
        <LiveInput
          type="number"
          aria-label="Width"
          min={1}
          max={100}
          value={String(pen.strokeWidth)}
          onCommit={(text) => {
            const width = Number(text)
            if (width > 0) change({ strokeWidth: Math.min(100, Math.max(1, width)) })
          }}
        />
      </label>
      <span className="hint">Hold Shift for a straight line. Press Escape when you&apos;re done.</span>
    </div>
  )
}
