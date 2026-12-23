import type { Bounds } from './geometry'
import type { ElementKind, ElementStyle, SceneElement } from './model'

const shapeStyle: ElementStyle = {
  fill: '#C1D2DE',
  stroke: '#084A79',
  strokeWidth: 2,
  strokeStyle: 'solid',
  cornerRadius: 0,
  sides: 6,
  starDepth: 0,
  opacity: 1,
  fontFamily: 'Calibri',
  fontSize: 20,
  textColor: '#001828',
  bold: false,
  italic: false,
  underline: false,
  align: 'center',
  verticalAlign: 'middle',
  route: 'straight',
  startHead: 'none',
  endHead: 'none'
}

const textStyle: ElementStyle = {
  ...shapeStyle,
  fill: 'transparent',
  strokeWidth: 0,
  fontSize: 28,
  align: 'left',
  verticalAlign: 'top'
}

const arrowStyle: ElementStyle = {
  ...shapeStyle,
  fill: 'transparent',
  strokeWidth: 3,
  fontSize: 18,
  endHead: 'triangle'
}

export function createElement(kind: ElementKind, bounds: Bounds, name = ''): SceneElement {
  const style = kind === 'text' ? textStyle : kind === 'arrow' ? arrowStyle : shapeStyle
  const { x, y, width, height } = bounds
  const points = kind === 'arrow' ? [{ x, y }, { x: x + width, y: y + height }] : []
  return {
    id: crypto.randomUUID(),
    kind,
    name,
    parent: null,
    locked: false,
    hidden: false,
    ...bounds,
    ...style,
    text: '',
    points,
    path: points,
    startAttachment: null,
    endAttachment: null
  }
}
