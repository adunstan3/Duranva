import { blankCells } from '../text/table'
import type { Bounds } from './geometry'
import type { ElementKind, ElementStyle, SceneElement } from './model'

const shapeStyle: ElementStyle = {
  fill: '#C1D2DE',
  stroke: '#084A79',
  strokeWidth: 2,
  strokeStyle: 'solid',
  cornerRadius: 0,
  sides: 6,
  standsFlat: true,
  starDepth: 0,
  beamwidth: 360,
  rings: 1,
  pattern: 'plain',
  opacity: 1,
  fontFamily: 'Calibri',
  fontSize: 20,
  textColor: '#001828',
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  list: 'none',
  align: 'center',
  verticalAlign: 'middle',
  route: 'straight',
  link: 'plain',
  startHead: 'none',
  endHead: 'none'
}

/** Shapes drawn by hand start plain. Symbols, coverage and arrows keep the Durandal colours. */
const plainStyle: ElementStyle = { ...shapeStyle, fill: '#FFFFFF', stroke: '#000000', strokeWidth: 1 }

const textStyle: ElementStyle = {
  ...shapeStyle,
  fill: 'transparent',
  strokeWidth: 0,
  fontSize: 28,
  align: 'left',
  verticalAlign: 'top'
}

const imageStyle: ElementStyle = { ...shapeStyle, fill: 'transparent', strokeWidth: 0 }

const sectionStyle: ElementStyle = { ...shapeStyle, fill: '#FFFFFF', strokeWidth: 0 }

const arrowStyle: ElementStyle = {
  ...shapeStyle,
  fill: 'transparent',
  strokeWidth: 3,
  fontSize: 18,
  endHead: 'triangle'
}

const noteStyle: ElementStyle = { ...shapeStyle, fill: '#FFE98A', strokeWidth: 0, fontSize: 16, align: 'left', verticalAlign: 'top' }

const styles: Partial<Record<ElementKind, ElementStyle>> = {
  rectangle: plainStyle,
  ellipse: plainStyle,
  triangle: plainStyle,
  diamond: plainStyle,
  polygon: plainStyle,
  text: textStyle,
  arrow: arrowStyle,
  image: imageStyle,
  note: noteStyle,
  section: sectionStyle,
  table: { ...shapeStyle, fill: '#FFFFFF', strokeWidth: 1, fontSize: 16, align: 'left' },
  symbol: { ...shapeStyle, verticalAlign: 'top' }
}

export function createElement(kind: ElementKind, bounds: Bounds, name = ''): SceneElement {
  const style = styles[kind] ?? shapeStyle
  const { x, y, width, height } = bounds
  const points = kind === 'arrow' ? [{ x, y }, { x: x + width, y: y + height }] : []
  return {
    id: crypto.randomUUID(),
    kind,
    name,
    parent: null,
    linkedTo: null,
    layerSet: null,
    locked: false,
    hidden: false,
    ...bounds,
    ...style,
    rotation: 0,
    text: '',
    data: [],
    cells: kind === 'table' ? blankCells(3, 3) : [],
    hasHeader: true,
    showData: false,
    showDistance: false,
    format: 'free',
    isMaster: false,
    master: null,
    symbol: '',
    outline: '',
    equation: '',
    asset: null,
    crop: { x: 0, y: 0, width: 1, height: 1 },
    points,
    path: points,
    squareFrom: null,
    startAttachment: null,
    endAttachment: null
  }
}
