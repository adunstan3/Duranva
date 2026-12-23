import { addAsset, getAsset } from '../document/assets'
import { createElement } from '../scene/defaults'
import { rotatePoint } from '../scene/geometry'
import {
  pageFormats,
  type ArrowHead,
  type ElementId,
  type ElementKind,
  type PageFormat,
  type Point,
  type SceneElement
} from '../scene/model'
import { layoutText } from '../text/layout'
import { groupPlace, isBox, presetOutlines, readOutline, readPlacement, type Place, type Placement } from './geometry'
import { children, find, isOn, numberOf, parseXml, relation } from './xml'

export interface ImportedPages {
  readonly elements: SceneElement[]
  readonly pages: number
  /** What couldn't be kept exactly. */
  readonly changes: ReadonlySet<string>
}

const unitsPerPixel = 9525
const pixelsPerPoint = 4 / 3
const pageGap = 80

type Draft = { -readonly [K in keyof SceneElement]: SceneElement[K] }

interface Paint {
  readonly colour: string
  readonly opacity: number
}

const hex = (value: string) => (/^[0-9a-f]{6}$/i.test(value) ? `#${value.toUpperCase()}` : '#000000')

function mix(colour: string, target: number, amount: number): string {
  const parts = [1, 3, 5].map((i) => Math.round(parseInt(colour.slice(i, i + 2), 16) * (1 - amount) + target * amount))
  return `#${parts.map((n) => Math.min(255, n).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

/** Reads a presentation, as made by Canva's "PPTX" download or PowerPoint. */
export async function importPresentation(
  files: Readonly<Record<string, Uint8Array>>,
  origin: Point,
  title: string
): Promise<ImportedPages> {
  const read = (path: string) => (files[path] ? parseXml(new TextDecoder().decode(files[path])) : null)

  /** The files that one part of the presentation refers to. */
  const linksOf = (path: string): Map<string, { target: string; type: string }> => {
    const [folder, name] = [path.slice(0, path.lastIndexOf('/')), path.slice(path.lastIndexOf('/') + 1)]
    return new Map(
      children(read(`${folder}/_rels/${name}.rels`)).map((link) => {
        const target = link.getAttribute('Target') ?? ''
        const parts = target.startsWith('/') ? [] : folder.split('/')
        for (const part of target.split('/')) {
          if (part === '..') parts.pop()
          else if (part && part !== '.') parts.push(part)
        }
        return [link.getAttribute('Id') ?? '', { target: parts.join('/'), type: link.getAttribute('Type') ?? '' }]
      })
    )
  }
  const linked = (path: string, type: string) =>
    [...linksOf(path).values()].find((link) => link.type.endsWith(`/${type}`))?.target ?? ''

  const main = 'ppt/presentation.xml'
  const presentation = read(main)
  if (!presentation) throw new Error('Not a presentation')
  const size = find(presentation, 'sldSz')
  const fileWidth = numberOf(size, 'cx', 12_192_000)
  const fileHeight = numberOf(size, 'cy', 6_858_000)
  const ratio = fileWidth / fileHeight
  const format = (Object.keys(pageFormats) as PageFormat[]).find(
    (key) => Math.abs(pageFormats[key].width / pageFormats[key].height / ratio - 1) < 0.01
  )
  const page = format ? pageFormats[format] : { width: fileWidth / unitsPerPixel, height: fileHeight / unitsPerPixel }
  /** File units to pixels, and the same for text, which is given in points. */
  const scale = page.width / fileWidth
  const textScale = scale * unitsPerPixel * pixelsPerPoint

  const elements: SceneElement[] = []
  const changes = new Set<string>()
  const mainLinks = linksOf(main)
  const slides = children(find(presentation, 'sldIdLst'), 'sldId').flatMap(
    (slide) => mainLinks.get(relation(slide, 'id') ?? '')?.target ?? []
  )

  for (const [number, path] of slides.entries()) {
    const slide = read(path)
    if (!slide) continue
    const links = linksOf(path)
    const layoutPath = linked(path, 'slideLayout')
    const masterPath = linked(layoutPath, 'slideMaster')
    const [layout, master] = [read(layoutPath), read(masterPath)]
    const theme = find(read(linked(masterPath, 'theme')), 'themeElements', 'clrScheme')
    const colourMap = find(master, 'clrMap')
    const corner = { x: origin.x + number * (page.width + pageGap), y: origin.y }
    const names = new Map<string, number>()
    const nextName = (label: string) => {
      names.set(label, (names.get(label) ?? 0) + 1)
      return `${label} ${names.get(label)}`
    }

    const section: Draft = createElement(
      'section',
      { ...corner, width: page.width, height: page.height },
      slides.length > 1 ? `${title} ${number + 1}` : title
    )
    section.format = format ?? 'free'

    /** The colour in a fill, line or text. Null means none was given. */
    const colourIn = (holder: Element | null): Paint | null => {
      const source = children(holder).find((e) => /Clr$/.test(e.localName))
      if (!source) return null
      let colour = '#000000'
      const value = source.getAttribute('val') ?? ''
      if (source.localName === 'srgbClr') colour = hex(value)
      else if (source.localName === 'sysClr') colour = hex(source.getAttribute('lastClr') ?? '')
      else if (source.localName === 'prstClr') colour = value === 'white' ? '#FFFFFF' : '#000000'
      else if (source.localName === 'schemeClr') {
        const entry = children(find(theme, colourMap?.getAttribute(value) ?? value))[0]
        colour = hex(entry?.getAttribute('lastClr') ?? entry?.getAttribute('val') ?? '')
      }
      const [modify, offset] = [find(source, 'lumMod'), find(source, 'lumOff')]
      if (modify) colour = mix(colour, 0, 1 - numberOf(modify, 'val', 100_000) / 100_000)
      if (offset) colour = mix(colour, 255, numberOf(offset, 'val') / 100_000)
      return { colour, opacity: numberOf(find(source, 'alpha'), 'val', 100_000) / 100_000 }
    }

    /** A plain fill. Gradients become the colour in their middle. */
    const paintOf = (holder: Element | null): Paint | 'none' | null => {
      if (find(holder, 'noFill')) return 'none'
      const plain = colourIn(find(holder, 'solidFill'))
      if (plain) return plain
      const stops = children(find(holder, 'gradFill', 'gsLst'), 'gs')
      if (stops.length === 0) return null
      changes.add('gradients became plain colours')
      return colourIn(stops[Math.floor(stops.length / 2)]!)
    }

    const imageFrom = async (blip: Element | null, flipX: boolean, flipY: boolean): Promise<string | null> => {
      // Canva stores drawings as SVG, with a picture beside it for programs that can't show those.
      const vector = blip?.getElementsByTagNameNS('*', 'svgBlip')[0]
      for (const source of [vector, blip]) {
        const bytes = files[links.get(relation(source, 'embed') ?? '')?.target ?? '']
        const asset = bytes && (await addAsset(new Uint8Array(bytes)))
        if (asset) return flipX || flipY ? mirrored(asset, flipX, flipY) : asset
      }
      changes.add('some pictures were in a format Duranva can’t show')
      return null
    }

    const make = (kind: ElementKind, at: Placement, label: string, parent: ElementId): Draft => {
      const bounds = {
        x: corner.x + at.x * scale,
        y: corner.y + at.y * scale,
        width: Math.max(1, at.width * scale),
        height: Math.max(1, at.height * scale)
      }
      const rotation = ((Math.round(at.rotation * 100) / 100) % 360 + 360) % 360
      return { ...createElement(kind, bounds, nextName(label)), parent, rotation }
    }

    const applyLine = (draft: Draft, line: Element | null, style: Element | null) => {
      const reference = find(style, 'lnRef')
      const paint = paintOf(line) ?? (line || numberOf(reference, 'idx') > 0 ? colourIn(reference) : null)
      if (!paint || paint === 'none') {
        draft.strokeWidth = 0
        return
      }
      draft.stroke = paint.colour
      draft.strokeWidth = Math.round(numberOf(line, 'w', unitsPerPixel) * scale * 100) / 100
      const dash = find(line, 'prstDash')?.getAttribute('val') ?? 'solid'
      draft.strokeStyle = /dot$/i.test(dash) && !/dash/i.test(dash) ? 'dotted' : dash === 'solid' ? 'solid' : 'dashed'
    }

    const applyText = (draft: Draft, body: Element | null, placeholder: string | null, height: number) => {
      const paragraphs = children(body, 'p')
      const runs = paragraphs.flatMap((p) => children(p, 'r').concat(children(p, 'fld')))
      const counters: number[] = []
      // A simple list stays a list. Anything else, such as one with levels, keeps its bullets as text.
      const kinds = paragraphs
        .filter((p) => children(p, 'r').some((run) => find(run, 't')?.textContent?.trim()))
        .map((p) => {
          const properties = find(p, 'pPr')
          const numbering = find(properties, 'buAutoNum')
          if (numberOf(properties, 'lvl') > 0 || children(p, 'br').length > 0 || numberOf(numbering, 'startAt', 1) !== 1) return 'none'
          return numbering ? 'number' : find(properties, 'buChar') ? 'bullet' : 'none'
        })
      const list = kinds.length > 0 && kinds.every((kind) => kind === kinds[0]) ? kinds[0]! : 'none'
      const text = paragraphs
        .map((paragraph) => {
          const properties = find(paragraph, 'pPr')
          const level = numberOf(properties, 'lvl')
          const bullet = find(properties, 'buChar')
          counters.length = level + 1
          let start = ''
          if (find(properties, 'buAutoNum')) {
            counters[level] = (counters[level] ?? 0) + 1
            start = `${counters[level]}. `
          } else {
            counters[level] = 0
            if (bullet) start = '• '
          }
          const words = children(paragraph)
            .map((part) => {
              if (part.localName === 'br') return '\n'
              if (part.localName !== 'r' && part.localName !== 'fld') return ''
              const written = find(part, 't')?.textContent ?? ''
              return find(part, 'rPr')?.getAttribute('cap') === 'all' ? written.toUpperCase() : written
            })
            .join('')
          return list === 'none' ? '  '.repeat(level) + start + words : words
        })
        .join('\n')
        .replace(/\s+$/, '')
      if (!text) return
      draft.text = text
      draft.list = list

      const length = (run: Element) => find(run, 't')?.textContent?.length ?? 0
      const longest = runs.toSorted((a, b) => length(b) - length(a))[0]
      const styles = [find(longest, 'rPr'), find(body, 'lstStyle', 'lvl1pPr', 'defRPr')]
      const signature = (run: Element) => {
        const style = find(run, 'rPr')
        const font = find(style, 'latin')?.getAttribute('typeface')
        return [style?.getAttribute('sz'), style?.getAttribute('b'), style?.getAttribute('i'), font, colourIn(find(style, 'solidFill'))?.colour].join()
      }
      if (new Set(runs.filter((run) => length(run) > 0).map(signature)).size > 1) {
        changes.add('text with mixed styles took its main style')
      }
      const setting = (name: string) => styles.find((style) => style?.hasAttribute(name)) ?? null
      const defaultPoints = placeholder && /title/i.test(placeholder) ? 44 : 18
      const typeface =
        styles.map((style) => find(style, 'latin')?.getAttribute('typeface')).find((name) => name && !name.startsWith('+')) ?? 'Calibri'
      const paint = styles.map((style) => paintOf(style)).find((p) => p && p !== 'none') as Paint | undefined
      const scheme = colourIn(find(theme, 'dk1'))
      draft.fontFamily = typeface.replace(/ (?:Bold|Italics?|Bold Italics?|Medium|Semi-Bold|Light|Heavy|Ultra-Bold)$/i, '')
      draft.bold = isOn(setting('b'), 'b') || / (?:semi-|ultra-)?bold| heavy/i.test(typeface)
      draft.italic = isOn(setting('i'), 'i') || / italic/i.test(typeface)
      draft.underline = (setting('u')?.getAttribute('u') ?? 'none') !== 'none'
      draft.strikethrough = (setting('strike')?.getAttribute('strike') ?? 'noStrike') !== 'noStrike'
      draft.fontSize = Math.round((numberOf(setting('sz'), 'sz', defaultPoints * 100) / 100) * textScale * 10) / 10
      draft.textColor = paint?.colour ?? scheme?.colour ?? '#000000'
      if (paint && draft.fill === 'transparent' && draft.strokeWidth === 0) draft.opacity *= paint.opacity

      const align = find(paragraphs[0], 'pPr')?.getAttribute('algn')
      if (align || draft.kind === 'text') draft.align = align === 'ctr' ? 'center' : align === 'r' ? 'right' : 'left'
      const frame = find(body, 'bodyPr')
      const anchor = frame?.getAttribute('anchor') ?? 't'
      draft.verticalAlign = anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top'
      if (draft.kind !== 'text') return

      // Text boxes have no padding here, so the box shrinks to where the words are.
      const [left, right] = [numberOf(frame, 'lIns', 91_440) * scale, numberOf(frame, 'rIns', 91_440) * scale]
      const [top, bottom] = [numberOf(frame, 'tIns', 45_720) * scale, numberOf(frame, 'bIns', 45_720) * scale]
      const box = { x: draft.x, y: draft.y, width: draft.width, height }
      const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      draft.width = Math.max(1, box.width - left - right)
      // A missing font can be wider than the original. Shrinking it a little keeps the same lines.
      const spacing = numberOf(find(paragraphs[0], 'pPr', 'lnSpc', 'spcPts'), 'val') / 100
      const lineHeight = spacing > 0 ? spacing * textScale : draft.fontSize * 1.2
      const expected = Math.max(text.split('\n').length, Math.round((height - top - bottom) / lineHeight))
      const original = draft.fontSize
      while (draft.fontSize > original * 0.75 && layoutText({ ...draft }).lines.length > expected) draft.fontSize *= 0.97
      draft.fontSize = Math.round(draft.fontSize * 10) / 10
      const used = layoutText({ ...draft }).box.height
      const spare = height - top - bottom - used
      const y = box.y + top + (anchor === 'ctr' ? spare / 2 : anchor === 'b' ? spare : 0)
      // Placed by its centre, which is what a rotated box turns around.
      const centre = rotatePoint({ x: box.x + left + draft.width / 2, y: y + used / 2 }, middle, draft.rotation)
      Object.assign(draft, { x: centre.x - draft.width / 2, y: centre.y - used / 2, height: used, verticalAlign: 'top' })
    }

    const addPicture = async (
      blipFill: Element,
      at: Placement,
      outline: string | null,
      name: string,
      parent: ElementId
    ): Promise<Draft> => {
      const draft = make('image', at, name, parent)
      const blip = find(blipFill, 'blip')
      draft.asset = await imageFrom(blip, at.flipX, at.flipY)
      draft.opacity = numberOf(find(blip, 'alphaModFix'), 'amt', 100_000) / 100_000
      if (outline && !isBox(outline)) draft.outline = outline
      const inset = (element: Element | null) => {
        const [l, t, r, b] = ['l', 't', 'r', 'b'].map((side) => numberOf(element, side) / 100_000)
        return { left: at.flipX ? r! : l!, right: at.flipX ? l! : r!, top: at.flipY ? b! : t!, bottom: at.flipY ? t! : b! }
      }
      // One rectangle picks a part of the picture. The other stretches it past the shape's edges.
      const source = inset(find(blipFill, 'srcRect'))
      const fill = inset(find(blipFill, 'stretch', 'fillRect'))
      const across = 1 - fill.left - fill.right
      const down = 1 - fill.top - fill.bottom
      const width = Math.max(0.001, 1 - source.left - source.right)
      const height = Math.max(0.001, 1 - source.top - source.bottom)
      const clamp = (n: number) => Math.min(1, Math.max(0, n))
      const x = clamp(source.left + (-fill.left / across) * width)
      const y = clamp(source.top + (-fill.top / down) * height)
      draft.crop = { x, y, width: Math.min(1 - x, width / Math.max(1, across)), height: Math.min(1 - y, height / Math.max(1, down)) }
      if (draft.crop.width <= 0 || draft.crop.height <= 0) draft.crop = { x: 0, y: 0, width: 1, height: 1 }
      return draft
    }

    const addLine = (shape: Element, at: Placement, preset: string, parent: ElementId) => {
      const draft = make('arrow', { ...at, rotation: 0 }, 'Line', parent)
      const [left, top, right, bottom] = [at.x, at.y, at.x + at.width, at.y + at.height].map(
        (value, i) => (i % 2 ? corner.y : corner.x) + value * scale
      ) as [number, number, number, number]
      const middle = { x: (left + right) / 2, y: (top + bottom) / 2 }
      const start = { x: at.flipX ? right : left, y: at.flipY ? bottom : top }
      const end = { x: at.flipX ? left : right, y: at.flipY ? top : bottom }
      const line = find(shape, 'spPr', 'ln')
      const head = (name: string): ArrowHead => {
        const type = find(line, name)?.getAttribute('type') ?? 'none'
        return type === 'none' ? 'none' : type === 'arrow' ? 'open' : type === 'oval' ? 'circle' : 'triangle'
      }
      draft.points = [start, end].map((point) => rotatePoint(point, middle, at.rotation))
      draft.route = preset.startsWith('bent') ? 'elbow' : preset.startsWith('curved') ? 'curved' : 'straight'
      draft.startHead = head('headEnd')
      draft.endHead = head('tailEnd')
      applyLine(draft, line, find(shape, 'style'))
      if (draft.strokeWidth === 0) draft.strokeWidth = 1
      elements.push(draft)
    }

    const inheritedPlacement = (shape: Element): Placement | null => {
      const wanted = shape.getElementsByTagNameNS('*', 'ph')[0]
      if (!wanted) return null
      for (const source of [layout, master]) {
        for (const other of source?.getElementsByTagNameNS('*', 'sp') ?? []) {
          const mark = other.getElementsByTagNameNS('*', 'ph')[0]
          const matches = wanted.hasAttribute('idx')
            ? mark?.getAttribute('idx') === wanted.getAttribute('idx')
            : mark?.getAttribute('type') === wanted.getAttribute('type')
          const placement = mark && matches ? readPlacement(find(other, 'spPr', 'xfrm')) : null
          if (placement) return placement
        }
      }
      return null
    }

    const addShape = async (shape: Element, place: Place, parent: ElementId) => {
      const properties = find(shape, 'spPr')
      const raw = readPlacement(find(properties, 'xfrm')) ?? inheritedPlacement(shape)
      if (!raw) return
      const at = place(raw)
      const preset = find(properties, 'prstGeom')?.getAttribute('prst') ?? 'rect'
      if (/^line$|connector/i.test(preset)) return addLine(shape, at, preset, parent)

      const custom = find(properties, 'custGeom')
      let outline = custom ? readOutline(custom, at) : null
      if (custom && !outline) changes.add('some unusual shapes became rectangles')
      const presetOutline = custom ? undefined : presetOutlines[preset]
      if (presetOutline) outline = flipOutline(presetOutline, at)

      const picture = find(properties, 'blipFill')
      if (picture) {
        const draft = await addPicture(picture, at, outline, 'Picture', parent)
        if (preset === 'ellipse' && !custom) draft.outline = circleOutline
        elements.push(draft)
        return
      }

      const body = find(shape, 'txBody')
      const placeholder = shape.getElementsByTagNameNS('*', 'ph')[0]
      const style = find(shape, 'style')
      const reference = find(style, 'fillRef')
      const fill = paintOf(properties) ?? (numberOf(reference, 'idx') > 0 ? colourIn(reference) : null)
      const line = find(properties, 'ln')
      const isPlain = !fill || fill === 'none'
      const hasWords = !!body?.textContent?.trim()
      const isTextBox = isPlain && hasWords && !paintIsVisible(paintOf(line)) && !outline

      const { kind, label, extra } = isTextBox
        ? { kind: 'text' as const, label: 'Text', extra: {} }
        : shapeFor(outline, preset, find(properties, 'prstGeom', 'avLst'), at, scale)
      const draft = Object.assign(make(kind, at, label, parent), extra)
      // An upside-down triangle is the same as one that's been turned around.
      if (at.flipY && !outline && kind !== 'text') draft.rotation = (draft.rotation + 180) % 360
      draft.fill = isPlain ? 'transparent' : fill.colour
      if (!isPlain) draft.opacity = fill.opacity
      applyLine(draft, line, style)
      if (hasWords) applyText(draft, body, placeholder ? (placeholder.getAttribute('type') ?? 'body') : null, at.height * scale)
      if (isPlain && draft.strokeWidth === 0 && !hasWords) return
      if (kind === 'rectangle' && !custom && !(preset in knownPresets)) changes.add('some unusual shapes became rectangles')
      elements.push(draft)
    }

    const addTable = (frame: Element, place: Place, parent: ElementId) => {
      const table = frame.getElementsByTagNameNS('*', 'tbl')[0]
      const raw = readPlacement(find(frame, 'xfrm'))
      if (!table || !raw) {
        changes.add('charts and other embedded objects were left out')
        return
      }
      const group: Draft = { ...createElement('group', { x: 0, y: 0, width: 0, height: 0 }, nextName('Table')), parent }
      const columns = children(find(table, 'tblGrid'), 'gridCol').map((column) => numberOf(column, 'w'))
      let y = raw.y
      for (const row of children(table, 'tr')) {
        const height = numberOf(row, 'h')
        let x = raw.x
        for (const [index, cell] of children(row, 'tc').entries()) {
          const across = columns.slice(index, index + numberOf(cell, 'gridSpan', 1)).reduce((sum, w) => sum + w, 0)
          if (!isOn(cell, 'hMerge') && !isOn(cell, 'vMerge')) {
            const at = place({ x, y, width: across, height, rotation: 0, flipX: false, flipY: false })
            const draft = make('rectangle', at, 'Cell', group.id)
            const properties = find(cell, 'tcPr')
            const paint = paintOf(properties)
            draft.fill = paint && paint !== 'none' ? paint.colour : 'transparent'
            const edge = ['lnL', 'lnT', 'lnR', 'lnB'].map((name) => find(properties, name)).find((e) => paintIsVisible(paintOf(e)))
            applyLine(draft, edge ?? null, null)
            applyText(draft, find(cell, 'txBody'), null, at.height * scale)
            elements.push(draft)
          }
          x += columns[index] ?? 0
        }
        y += height
      }
      elements.push(group)
    }

    const addAll = async (tree: Element | null, place: Place, parent: ElementId): Promise<void> => {
      for (const item of children(tree)) {
        // Newer drawings are followed by an older version, which is the one that's understood here.
        if (item.localName === 'AlternateContent') await addAll(find(item, 'Fallback'), place, parent)
        else if (item.localName === 'sp' || item.localName === 'cxnSp') await addShape(item, place, parent)
        else if (item.localName === 'graphicFrame') addTable(item, place, parent)
        else if (item.localName === 'pic') {
          const properties = find(item, 'spPr')
          const raw = readPlacement(find(properties, 'xfrm')) ?? inheritedPlacement(item)
          const fill = find(item, 'blipFill')
          if (!raw || !fill) continue
          const at = place(raw)
          const isRound = find(properties, 'prstGeom')?.getAttribute('prst') === 'ellipse'
          const outline = isRound ? circleOutline : readOutline(find(properties, 'custGeom'), at)
          const draft = await addPicture(fill, at, outline, 'Picture', parent)
          applyLine(draft, find(properties, 'ln'), null)
          elements.push(draft)
        } else if (item.localName === 'grpSp') {
          const group: Draft = { ...createElement('group', { x: 0, y: 0, width: 0, height: 0 }, nextName('Group')), parent }
          const start = elements.length
          await addAll(item, groupPlace(find(item, 'grpSpPr', 'xfrm'), place), group.id)
          const count = elements.length - start
          // A group of one is only there because of how Canva saves things.
          if (count === 1) elements[start] = { ...elements[start]!, parent }
          else if (count > 1) elements.push(group)
        }
      }
    }

    elements.push(section)
    const background = [slide, layout, master].map((part) => find(part, 'cSld', 'bg', 'bgPr')).find(Boolean) ?? null
    const paint = paintOf(background)
    if (paint && paint !== 'none') section.fill = paint.colour
    const backgroundPicture = find(find(slide, 'cSld', 'bg', 'bgPr'), 'blipFill')
    if (backgroundPicture) {
      const whole = { x: 0, y: 0, width: fileWidth, height: fileHeight, rotation: 0, flipX: false, flipY: false }
      elements.push(await addPicture(backgroundPicture, whole, null, 'Background', section.id))
    }
    await addAll(find(slide, 'cSld', 'spTree'), (placement) => placement, section.id)
  }
  return { elements, pages: elements.filter((e) => e.kind === 'section').length, changes }
}

const paintIsVisible = (paint: Paint | 'none' | null) => paint !== null && paint !== 'none'

const circleOutline =
  'M0.5 0C0.77614 0 1 0.22386 1 0.5C1 0.77614 0.77614 1 0.5 1C0.22386 1 0 0.77614 0 0.5C0 0.22386 0.22386 0 0.5 0Z'

const flipOutline = (outline: string, { flipX, flipY }: Placement) =>
  outline.replace(/([\d.]+) ([\d.]+)/g, (_all, x: string, y: string) => `${flipX ? 1 - Number(x) : x} ${flipY ? 1 - Number(y) : y}`)

const polygons: Record<string, number> = { pentagon: 5, hexagon: 6, heptagon: 7, octagon: 8, decagon: 10, dodecagon: 12 }
const knownPresets: Record<string, true> = { rect: true, roundRect: true }

function shapeFor(
  outline: string | null,
  preset: string,
  adjustments: Element | null,
  at: Placement,
  scale: number
): { kind: ElementKind; label: string; extra: Partial<Draft> } {
  if (outline && !isBox(outline)) return { kind: 'freeform', label: 'Shape', extra: { outline } }
  if (outline) return { kind: 'rectangle', label: 'Rectangle', extra: {} }
  if (preset === 'ellipse') return { kind: 'ellipse', label: 'Ellipse', extra: {} }
  if (preset === 'triangle') return { kind: 'triangle', label: 'Triangle', extra: {} }
  if (preset === 'diamond') return { kind: 'diamond', label: 'Diamond', extra: {} }
  if (polygons[preset]) return { kind: 'polygon', label: 'Polygon', extra: { sides: polygons[preset] } }
  const star = /^star(\d+)$/.exec(preset)
  if (star) return { kind: 'polygon', label: 'Star', extra: { sides: Number(star[1]), starDepth: 0.5, standsFlat: Number(star[1]) % 2 === 1 } }
  if (preset === 'roundRect') {
    const amount = Number(/val (\d+)/.exec(find(adjustments, 'gd')?.getAttribute('fmla') ?? '')?.[1] ?? 16_667) / 100_000
    return { kind: 'rectangle', label: 'Rectangle', extra: { cornerRadius: Math.min(at.width, at.height) * scale * amount } }
  }
  return { kind: 'rectangle', label: 'Rectangle', extra: {} }
}

/** Wraps a picture in an SVG that shows it mirrored. */
async function mirrored(id: string, flipX: boolean, flipY: boolean): Promise<string | null> {
  const { bytes, type } = getAsset(id)!
  let binary = ''
  for (let i = 0; i < bytes.length; i += 32_768) binary += String.fromCharCode(...bytes.subarray(i, i + 32_768))
  const transform = `translate(${flipX ? 1000 : 0} ${flipY ? 1000 : 0}) scale(${flipX ? -1 : 1} ${flipY ? -1 : 1})`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000" preserveAspectRatio="none"><image width="1000" height="1000" preserveAspectRatio="none" transform="${transform}" href="data:${type};base64,${btoa(binary)}"/></svg>`
  return addAsset(new TextEncoder().encode(svg))
}
