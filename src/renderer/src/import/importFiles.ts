import { unzipSync } from 'fflate'
import type { DocumentSession } from '../document/session'
import type { Editor } from '../editor/editor'
import { importImages } from '../images/importImages'
import type { Point } from '../scene/model'
import { importPresentation } from './pptx'
import { addTikz } from '../tikz/add'

export const importTypes = '.pptx,.tex,.tikz,.zip,.svg,.png,.jpg,.jpeg,.gif,.webp,.bmp'

const imageName = /\.(svg|png|jpe?g|gif|webp|bmp)$/i
const codeName = /\.(tex|tikz)$/i
/** Guards against files made to unpack to an enormous size. */
const maximumUnpacked = 2 ** 30

function unpack(bytes: Uint8Array): Record<string, Uint8Array<ArrayBuffer>> {
  let total = 0
  return unzipSync(bytes, {
    filter: ({ originalSize }) => {
      total += originalSize
      if (total > maximumUnpacked) throw new Error('Too large')
      return true
    }
  }) as Record<string, Uint8Array<ArrayBuffer>>
}

/** Designs downloaded together from Canva arrive in one ZIP file. */
async function expand(file: File): Promise<File[]> {
  if (!/\.zip$/i.test(file.name)) return [file]
  return Object.entries(unpack(new Uint8Array(await file.arrayBuffer())))
    .filter(([name]) => (/\.pptx$/i.test(name) || imageName.test(name) || codeName.test(name)) && !name.startsWith('__MACOSX/'))
    .map(([name, bytes]) => new File([bytes], name.split('/').at(-1)!))
}

/** Adds presentations as pages, and images as images. Says how it went. */
export async function importFiles(session: DocumentSession, editor: Editor, files: readonly File[], at?: Point): Promise<void> {
  const failed: string[] = []
  const images: File[] = []
  const changes = new Set<string>()
  let pages = 0
  const attempt = async (name: string, task: () => Promise<void>) => {
    try {
      await task()
    } catch {
      failed.push(name)
    }
  }
  for (const file of files) {
    await attempt(file.name, async () => {
      for (const item of await expand(file)) {
        if (imageName.test(item.name)) images.push(item)
        else if (codeName.test(item.name)) await attempt(item.name, async () => addTikz(editor, session, await item.text(), at))
        else {
          await attempt(item.name, async () => {
            const parts = unpack(new Uint8Array(await item.arrayBuffer()))
            const title = item.name.replace(/\.[^.]+$/, '')
            const result = await importPresentation(parts, editor.nextPagePosition(), title)
            if (result.pages === 0) throw new Error('No pages')
            editor.addPages(result.elements)
            pages += result.pages
            for (const change of result.changes) changes.add(change)
          })
        }
      }
    })
  }
  if (pages > 0) {
    const added = `Added ${pages} ${pages === 1 ? 'section' : 'sections'}.`
    session.tell(changes.size > 0 ? `${added} Not everything could be kept exactly: ${[...changes].join('; ')}.` : added)
  }
  if (images.length > 0) await importImages(editor, images, at)
  if (failed.length > 0) {
    const isCode = failed.every((name) => codeName.test(name))
    throw new Error(`Couldn't read ${failed.join(', ')}. ${isCode ? 'There was no TikZ picture in it that can be shown as shapes.' : 'In Canva, choose Share, Download, then PPTX or SVG.'}`)
  }
}
