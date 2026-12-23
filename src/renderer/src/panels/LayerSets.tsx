import { useEditor } from '../editor/useEditor'
import { Icon } from './LayerIcon'
import { LiveInput } from './properties/LiveInput'

/** Named sets of objects that can be shown or hidden together, wherever they are in the drawing. */
export function LayerSets() {
  const { editor, state } = useEditor()
  const { scene, selection } = state
  const { layerSets } = scene.settings
  return (
    <section className="layer-sets" aria-label="Layer sets">
      <h3>Layer sets</h3>
      {layerSets.map(({ id, name, hidden }) => {
        const count = scene.order.filter((e) => scene.elements[e]!.layerSet === id).length
        const isMember = selection.length > 0 && selection.every((e) => scene.elements[e]?.layerSet === id)
        return (
          <div key={id} className={hidden ? 'layer-set dimmed' : 'layer-set'}>
            <button
              type="button"
              className={hidden ? 'small flag on' : 'small flag'}
              aria-label={`${hidden ? 'Show' : 'Hide'} set ${name}`}
              title={hidden ? 'Show' : 'Hide'}
              onClick={() => editor.changeLayerSet(id, { hidden: !hidden })}
            >
              <Icon name={hidden ? 'hidden' : 'visible'} />
            </button>
            <LiveInput type="text" aria-label="Set name" maxLength={100} value={name} onCommit={(text) => text.trim() && editor.changeLayerSet(id, { name: text.trim() })} />
            <button type="button" title={`Select what's in this set (${count})`} disabled={count === 0 || hidden} onClick={() => editor.selectLayerSet(id)}>
              {count}
            </button>
            <button
              type="button"
              aria-label={`${isMember ? 'Take selection out of' : 'Put selection in'} ${name}`}
              title={isMember ? 'Take the selection out of this set' : 'Put the selection in this set'}
              disabled={selection.length === 0}
              onClick={() => editor.putInLayerSet(isMember ? null : id)}
            >
              {isMember ? '−' : '+'}
            </button>
            <button type="button" aria-label={`Remove set ${name}`} title="Remove this set. Its objects stay." onClick={() => editor.removeLayerSet(id)}>
              ×
            </button>
          </div>
        )
      })}
      {layerSets.length === 0 && <p className="hint">Show or hide groups of objects together, such as friendly, threat and terrain.</p>}
      <button type="button" className="wide-button" onClick={() => editor.addLayerSet()}>
        {selection.length > 0 ? 'New set from selection' : 'New set'}
      </button>
    </section>
  )
}
