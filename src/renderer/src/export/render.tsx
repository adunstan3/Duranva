import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { MarkingBands } from '../canvas/MarkingBands'
import { ShapeView } from '../canvas/ShapeView'
import { assetUrl, getAsset } from '../document/assets'
import { fontRules } from './fontData'
import type { Rasteriser } from './pptx'
import { symbolArea, type ExportTarget } from './targets'

const svgNamespace = 'http://www.w3.org/2000/svg'

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error("The picture couldn't be read."))
    reader.readAsDataURL(blob)
  })

/** Draws a page or picture as a complete SVG file, with its pictures and fonts inside it. */
export async function renderSvg({ bounds, elements, marking }: ExportTarget, transparent: boolean): Promise<string> {
  const { x, y, width, height } = bounds
  const shown = transparent ? elements.filter((e) => e.kind !== 'section') : elements
  // React can't draw at once while it's in the middle of drawing something else, so let it finish.
  await Promise.resolve()
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      <svg xmlns={svgNamespace} width={width} height={height} viewBox={`${x} ${y} ${width} ${height}`}>
        {!transparent && <rect x={x} y={y} width={width} height={height} fill="#FFFFFF" />}
        {shown.map((element) => (
          <ShapeView key={element.id} element={element} />
        ))}
        {marking && <MarkingBands marking={marking} area={bounds} />}
      </svg>
    )
  )
  const svg = host.querySelector('svg')!.cloneNode(true) as SVGSVGElement
  root.unmount()

  // Leave out what only helps with editing.
  for (const node of svg.querySelectorAll('[data-export="skip"]')) node.remove()
  for (const node of svg.querySelectorAll('[data-element-id]')) node.removeAttribute('data-element-id')

  const pictures = new Map<string, string>()
  for (const id of new Set(shown.map((e) => e.asset))) {
    const asset = id && getAsset(id)
    if (asset) pictures.set(assetUrl(id)!, await toDataUrl(new Blob([asset.bytes], { type: asset.type })))
  }
  for (const node of svg.querySelectorAll('image')) {
    const data = pictures.get(node.getAttribute('href') ?? '')
    if (data) node.setAttribute('href', data)
  }

  const fonts = await fontRules(shown)
  if (fonts) {
    const style = document.createElementNS(svgNamespace, 'style')
    style.textContent = fonts
    svg.prepend(style)
  }
  return new XMLSerializer().serializeToString(svg)
}

/** Limits of the browser's canvas. */
const maximumSide = 16_384
const maximumPixels = 250_000_000

async function drawPng(image: HTMLImageElement, width: number, height: number, name: string): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(image, 0, 0, width, height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error(`${name} couldn't be turned into a PNG.`)
  return new Uint8Array(await blob.arrayBuffer())
}

export async function renderPng(target: ExportTarget, scale: number, transparent: boolean): Promise<Uint8Array> {
  const width = Math.round(target.bounds.width * scale)
  const height = Math.round(target.bounds.height * scale)
  if (Math.max(width, height) > maximumSide || width * height > maximumPixels) {
    throw new Error(`${target.name} is too big for a PNG at this size. Choose a smaller size, or export a PDF or SVG.`)
  }
  const url = URL.createObjectURL(new Blob([await renderSvg(target, transparent)], { type: 'image/svg+xml' }))
  try {
    const image = new Image(width, height)
    image.src = url
    await image.decode()
    return await drawPng(image, width, height, target.name)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Draws the parts of a presentation that PowerPoint has no shapes for. */
export const rasteriser: Rasteriser = {
  async symbol(element) {
    const { name } = element
    const bounds = symbolArea(element)
    const { width, height } = bounds
    const target = { name, bounds, elements: [element], marking: null }
    const scale = Math.min(4, 2000 / Math.max(width, height))
    return { png: await renderPng(target, scale, true), svg: new TextEncoder().encode(await renderSvg(target, true)) }
  },
  async picture(asset) {
    const image = new Image()
    image.src = assetUrl(asset)!
    await image.decode()
    return drawPng(image, image.naturalWidth, image.naturalHeight, asset)
  }
}

/** A web page with one target on each sheet, for making PDFs and printing. */
export async function renderPages(targets: readonly ExportTarget[], purpose: 'pdf' | 'print'): Promise<string> {
  const pages = await Promise.all(targets.map((target) => renderSvg(target, false)))
  const css =
    purpose === 'pdf'
      ? targets
          .map(({ bounds: { width, height } }, i) => {
            return `@page p${i}{size:${width}px ${height}px;margin:0}.p${i}{page:p${i};width:${width}px;height:${height}px}`
          })
          .join('')
      : '@page{margin:5mm}.sheet{height:100vh;display:grid;place-items:center}svg{max-width:100%;max-height:100vh}'
  const sheets = pages.map((svg, i) => `<div class="sheet p${i}">${svg}</div>`).join('')
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'"><style>body{margin:0}svg{display:block}.sheet{overflow:hidden}.sheet:not(:last-child){break-after:page}${css}</style></head><body>${sheets}</body></html>`
}
