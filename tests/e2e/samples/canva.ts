import { strToU8, zipSync } from 'fflate'

/** A 2×1 picture: red on the left, blue on the right. */
const picture = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8DAwPAfAAcAAf9mtn8AAAAAAElFTkSuQmCC',
  'base64'
)
const drawing =
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#0A8F5B"/></svg>'

const namespaces =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const relationships = (...links: [id: string, type: string, target: string][]) =>
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links
    .map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`)
    .join('')}</Relationships>`

const place = (x: number, y: number, w: number, h: number, more = '') =>
  `<a:xfrm flipH="false" flipV="false" rot="0" ${more}><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`.replace(
    /(flipH|rot)="[^"]*" (?=.*\1=)/g,
    ''
  )
const path = (w: number, h: number, body: string) =>
  `<a:custGeom><a:avLst/><a:pathLst><a:path w="${w}" h="${h}">${body}</a:path></a:pathLst></a:custGeom>`
const point = (x: number, y: number) => `<a:pt x="${x}" y="${y}"/>`
const box = (w: number, h: number) =>
  path(w, h, `<a:moveTo>${point(0, 0)}</a:moveTo><a:lnTo>${point(w, 0)}</a:lnTo><a:lnTo>${point(w, h)}</a:lnTo><a:lnTo>${point(0, h)}</a:lnTo><a:lnTo>${point(0, 0)}</a:lnTo><a:close/>`)
const colour = (value: string) => `<a:solidFill><a:srgbClr val="${value}"/></a:solidFill>`
const shape = (name: string, properties: string, body = '') =>
  `<p:sp><p:nvSpPr><p:cNvPr name="${name}" id="2"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${properties}</p:spPr>${body}</p:sp>`
const text = (words: string, size: number, more = '') =>
  `<p:txBody><a:bodyPr anchor="t" rtlCol="false" tIns="0" lIns="0" bIns="0" rIns="0"><a:spAutoFit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="${size}" ${more}>${colour('D62828')}<a:latin typeface="Open Sans Bold"/></a:rPr><a:t>${words}</a:t></a:r></a:p></p:txBody>`

const slides = [
  shape('Freeform 1', place(1_000_000, 1_000_000, 4_000_000, 3_000_000) + box(400, 300) + colour('F4A261')) +
    shape(
      'Freeform 2',
      place(7_000_000, 1_000_000, 3_000_000, 3_000_000) +
        path(100, 100, `<a:moveTo>${point(0, 100)}</a:moveTo><a:cubicBezTo>${point(0, 0)}${point(100, 0)}${point(100, 100)}</a:cubicBezTo><a:close/>`) +
        colour('2A9D8F')
    ) +
    shape(
      'Freeform 3',
      place(12_000_000, 1_000_000, 4_000_000, 2_000_000, 'flipH="true"') + box(4, 2) + '<a:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect l="0" t="0" r="0" b="0"/></a:stretch></a:blipFill>'
    ) +
    shape('TextBox 4', place(1_000_000, 5_000_000, 8_000_000, 900_000) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>', text('Signal plan', 6000, 'b="true"')) +
    `<p:cxnSp><p:nvCxnSpPr><p:cNvPr name="AutoShape 5" id="5"/></p:nvCxnSpPr><p:spPr>${place(1_000_000, 7_000_000, 4_000_000, 1_000_000)}<a:prstGeom prst="line"/><a:ln w="38100">${colour('000000')}<a:tailEnd type="triangle"/></a:ln></p:spPr></p:cxnSp>`,
  `<p:grpSp><p:nvGrpSpPr><p:cNvPr name="Group 1" id="2"/></p:nvGrpSpPr><p:grpSpPr><a:xfrm rot="5400000"><a:off x="4000000" y="4000000"/><a:ext cx="4000000" cy="2000000"/><a:chOff x="0" y="0"/><a:chExt cx="400" cy="200"/></a:xfrm></p:grpSpPr>` +
    shape('Freeform 2', place(0, 0, 200, 200) + box(200, 200) + colour('264653')) +
    shape(
      'Freeform 3',
      place(200, 0, 200, 200) + box(200, 200) + '<a:blipFill><a:blip r:embed="rId2"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId3"/></a:ext></a:extLst></a:blip><a:stretch><a:fillRect/></a:stretch></a:blipFill>'
    ) +
    '</p:grpSp>'
]

/** A made-up design, put together the way Canva's PPTX download is: 1920 × 1080, two pages. */
export function canvaDesign(): Buffer {
  const files: Record<string, Uint8Array> = {
    'ppt/presentation.xml': strToU8(
      `<p:presentation ${namespaces}><p:sldIdLst><p:sldId id="256" r:id="rId6"/><p:sldId id="257" r:id="rId7"/></p:sldIdLst><p:sldSz cx="18288000" cy="10287000"/></p:presentation>`
    ),
    'ppt/_rels/presentation.xml.rels': strToU8(
      relationships(['rId6', 'slide', 'slides/slide1.xml'], ['rId7', 'slide', 'slides/slide2.xml'])
    ),
    'ppt/media/image1.png': picture,
    'ppt/media/image2.svg': strToU8(drawing)
  }
  slides.forEach((body, i) => {
    files[`ppt/slides/slide${i + 1}.xml`] = strToU8(
      `<p:sld ${namespaces}><p:cSld><p:bg><p:bgPr>${colour(i ? 'E9ECEF' : 'FFF8E7')}</p:bgPr></p:bg><p:spTree><p:nvGrpSpPr/><p:grpSpPr/>${body}</p:spTree></p:cSld></p:sld>`
    )
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = strToU8(
      relationships(['rId2', 'image', '../media/image1.png'], ['rId3', 'image', '../media/image2.svg'])
    )
  })
  return Buffer.from(zipSync(files))
}
