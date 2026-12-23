import { strToU8, zipSync, type Zippable } from 'fflate'

/** Escapes text for XML, without the control characters that XML can't hold. */
export const escapeXml = (text: string): string =>
  // eslint-disable-next-line no-control-regex
  text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)

export interface Slide {
  /** The shapes on the slide, as XML. */
  readonly shapes: string
  readonly background: string
  /** Pictures by the relationship ID that the shapes use. */
  readonly media: ReadonlyMap<string, { readonly bytes: Uint8Array; readonly extension: string }>
}

const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packages = 'http://schemas.openxmlformats.org/package/2006'
const content = 'application/vnd.openxmlformats-officedocument'
const names = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${office}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`

const xml = (body: string) => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`)
const relations = (links: readonly (readonly [id: string, type: string, target: string])[]) =>
  xml(
    `<Relationships xmlns="${packages}/relationships">${links
      .map(([id, type, target]) => `<Relationship Id="${id}" Type="${office}/${type}" Target="${target}"/>`)
      .join('')}</Relationships>`
  )
const tree = (shapes: string) =>
  `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree>`

const colours = {
  dk1: '001828',
  lt1: 'FFFFFF',
  dk2: '084A79',
  lt2: 'E9E9ED',
  accent1: '084A79',
  accent2: 'C1D2DE',
  accent3: '2A7F62',
  accent4: 'F0A202',
  accent5: 'C62828',
  accent6: '6B7A8F',
  hlink: '084A79',
  folHlink: '6B7A8F'
}
const plainFill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
const theme = `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Duranva"><a:themeElements><a:clrScheme name="Durandal">${Object.entries(
  colours
)
  .map(([name, value]) => `<a:${name}><a:srgbClr val="${value}"/></a:${name}>`)
  .join('')}</a:clrScheme><a:fontScheme name="Duranva"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Duranva"><a:fillStyleLst>${plainFill.repeat(
  3
)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln w="9525">${plainFill}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(
  3
)}</a:effectStyleLst><a:bgFillStyleLst>${plainFill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`

const colourMap =
  'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"'

/** Puts slides together as a PowerPoint file. Sizes are in PowerPoint's units, 914,400 to the inch. */
export function packPresentation(slides: readonly Slide[], width: number, height: number): Uint8Array {
  const files: Zippable = {}
  const extensions = new Set<string>()
  slides.forEach(({ shapes, background, media }, i) => {
    const links: [string, string, string][] = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]
    for (const [id, { bytes, extension }] of media) {
      const file = `image${i + 1}-${id}.${extension}`
      extensions.add(extension)
      files[`ppt/media/${file}`] = [bytes, { level: extension === 'svg' ? 6 : 0 }]
      links.push([id, 'image', `../media/${file}`])
    }
    files[`ppt/slides/slide${i + 1}.xml`] = xml(
      `<p:sld ${names}><p:cSld>${background}${tree(shapes)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
    )
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = relations(links)
  })

  const pictureTypes: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml' }
  const part = (path: string, type: string) => `<Override PartName="/ppt/${path}" ContentType="${content}.${type}+xml"/>`
  files['[Content_Types].xml'] = xml(
    `<Types xmlns="${packages}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[
      ...extensions
    ]
      .map((e) => `<Default Extension="${e}" ContentType="${pictureTypes[e]}"/>`)
      .join('')}${part('presentation.xml', 'presentationml.presentation.main')}${part('slideMasters/slideMaster1.xml', 'presentationml.slideMaster')}${part(
      'slideLayouts/slideLayout1.xml',
      'presentationml.slideLayout'
    )}${part('theme/theme1.xml', 'theme')}${slides.map((_, i) => part(`slides/slide${i + 1}.xml`, 'presentationml.slide')).join('')}</Types>`
  )
  files['_rels/.rels'] = relations([['rId1', 'officeDocument', 'ppt/presentation.xml']])
  files['ppt/presentation.xml'] = xml(
    `<p:presentation ${names}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides
      .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
      .join('')}</p:sldIdLst><p:sldSz cx="${width}" cy="${height}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`
  )
  files['ppt/_rels/presentation.xml.rels'] = relations([
    ['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'],
    ...slides.map((_, i) => [`rId${i + 2}`, 'slide', `slides/slide${i + 1}.xml`] as const),
    [`rId${slides.length + 2}`, 'theme', 'theme/theme1.xml']
  ])
  files['ppt/theme/theme1.xml'] = xml(theme)
  files['ppt/slideMasters/slideMaster1.xml'] = xml(
    `<p:sldMaster ${names}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>${tree(
      ''
    )}</p:cSld><p:clrMap ${colourMap}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`
  )
  files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = relations([
    ['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'],
    ['rId2', 'theme', '../theme/theme1.xml']
  ])
  files['ppt/slideLayouts/slideLayout1.xml'] = xml(
    `<p:sldLayout ${names} type="blank" preserve="1"><p:cSld name="Blank">${tree('')}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`
  )
  files['ppt/slideLayouts/_rels/slideLayout1.xml.rels'] = relations([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])
  return zipSync(files)
}
