import { assetUrl } from '../document/assets'
import { toScreen, type Camera } from '../editor/camera'
import { fullImageBounds } from '../images/crop'
import { centreOf } from '../scene/geometry'
import type { SceneElement } from '../scene/model'
import { ResizeHandles } from './SelectionOverlay'

/** Shows the whole picture faintly, with a frame around the part that's kept. */
export function CropOverlay({ element, camera }: { element: SceneElement; camera: Camera }) {
  const box = toScreen(camera, element)
  const centre = centreOf(box)
  return (
    <g className="selection cropping" transform={`rotate(${element.rotation} ${centre.x} ${centre.y})`}>
      <image
        href={element.asset ? assetUrl(element.asset) : undefined}
        opacity={0.35}
        preserveAspectRatio="none"
        pointerEvents="none"
        {...toScreen(camera, fullImageBounds(element))}
      />
      <rect className="crop-frame" data-testid="crop-frame" data-crop-frame {...box} />
      <ResizeHandles box={box} rotation={element.rotation} />
    </g>
  )
}
