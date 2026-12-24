import { useEffect, useMemo, useRef, useState } from 'react'
import type { ExportType } from '../../../shared/api'
import { fileMark, markedName } from '../../../shared/fileNames'
import { locationName } from '../document/session'
import { useSession } from '../document/useSession'
import { useEditor } from '../editor/useEditor'
import { renderPptx } from '../export/pptx'
import { symbolParts } from '../tikz/symbols'
import { writeTikz } from '../tikz/write'
import { rasteriser, renderPages, renderPng, renderSvg } from '../export/render'
import { pagesIn } from '../scene/masters'
import { pageTargets, pictureTarget, type ExportTarget } from '../export/targets'
import { TikzDialog } from './TikzDialog'

type Source = 'selection' | 'pages' | 'canvas'

const formats: { value: ExportType; label: string; hint: string }[] = [
  { value: 'png', label: 'PNG', hint: 'A picture for documents, slides and email' },
  { value: 'pdf', label: 'PDF', hint: 'Sharp at any size, with every section in one file' },
  { value: 'svg', label: 'SVG', hint: 'Can be edited in other drawing programs' },
  { value: 'pptx', label: 'PowerPoint', hint: 'A slide for each section, with shapes and text you can edit' },
  { value: 'tex', label: 'TikZ', hint: 'Code for LaTeX documents, to copy, view or save' }
]
const scales = [1, 2, 3, 4]

export function ExportDialog() {
  const { editor, state } = useEditor()
  const { session, state: document } = useSession()
  const { scene, selection } = state
  const { location } = document
  const documentName = locationName(location) ?? 'Untitled'
  const pages = pagesIn(scene)
  const [source, setSource] = useState<Source>(
    selection.length > 0 ? 'selection' : pages.length > 0 ? 'pages' : 'canvas'
  )
  const [format, setFormat] = useState<ExportType>('png')
  const [scale, setScale] = useState(2)
  const [transparent, setTransparent] = useState(false)
  const hasNotes = Object.values(scene.elements).some((e) => e.kind === 'note')
  // Someone who picked only notes surely wants to see them.
  const [isWhole, setWhole] = useState(false)
  const [fitsWidth, setFitsWidth] = useState(true)
  /** What the code viewer shows. */
  const [code, setCode] = useState<string | null>(null)
  const [notes, setNotes] = useState(() => selection.length > 0 && selection.every((id) => scene.elements[id]?.kind === 'note'))
  // On every time the window opens, so that leaving them out is always a choice.
  const [banners, setBanners] = useState(true)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const root = useRef<HTMLDialogElement>(null)
  const close = () => editor.openDialog(null)

  const targets = useMemo((): ExportTarget[] => {
    if (source === 'pages') return pageTargets(scene, undefined, notes, banners)
    const onlyPages = selection.every((id) => scene.elements[id]?.kind === 'section')
    if (source === 'selection' && onlyPages) return pageTargets(scene, selection, notes, banners)
    const picture = pictureTarget(scene, documentName, source === 'selection' ? selection : undefined, notes, banners)
    return picture ? [picture] : []
  }, [source, scene, selection, documentName, notes, banners])

  const isClear = transparent && (format === 'png' || format === 'svg')
  const [first] = targets

  useEffect(() => root.current!.showModal(), [])
  useEffect(() => {
    if (!first) return
    let url: string | null = null
    let stopped = false
    renderSvg(first, isClear).then(
      (svg) => {
        if (stopped) return
        url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
        setPreview(url)
      },
      (error: unknown) => setProblem(String(error))
    )
    return () => {
      stopped = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [first, isClear])

  const mark = fileMark(scene.settings.marking?.text)
  const nameOf = ({ name }: ExportTarget) =>
    markedName(name === documentName ? name : `${documentName} - ${name}`, mark)

  async function run(task: () => Promise<{ status: string; message?: string; path?: string }>, done: string) {
    setBusy(true)
    setProblem(null)
    try {
      const result = await task()
      if (result.status === 'failed') setProblem(result.message ?? 'Something went wrong.')
      if (result.status === 'done') {
        close()
        session.tell(result.path ? `${done} ${result.path}` : done)
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  const hasPictures = targets.some(({ elements }) => elements.some((e) => e.kind === 'image'))
  const tikz = () => writeTikz(targets, { isWhole, fitsWidth }, symbolParts)
  const copyCode = () =>
    run(async () => {
      await navigator.clipboard.writeText(await tikz())
      return { status: 'done' }
    }, 'The TikZ code is on the clipboard.')
  const viewCode = () =>
    run(async () => {
      setCode(await tikz())
      return { status: 'shown' }
    }, '')
  const saveCode = (text: string) => {
    const name = targets.length === 1 ? nameOf(first!) : markedName(documentName, mark)
    return window.duranva.exportFiles('tex', [{ name, data: new TextEncoder().encode(text) }], mark)
  }

  const save = () =>
    run(async () => {
      if (format === 'tex') return saveCode(await tikz())
      if (format === 'pdf') {
        const name = targets.length === 1 ? nameOf(first!) : markedName(documentName, mark)
        return window.duranva.exportPdf(name, await renderPages(targets, 'pdf'), mark)
      }
      if (format === 'pptx') {
        const name = targets.length === 1 ? nameOf(first!) : markedName(documentName, mark)
        return window.duranva.exportFiles(format, [{ name, data: await renderPptx(targets, rasteriser) }], mark)
      }
      const files = []
      for (const target of targets) {
        const data =
          format === 'png'
            ? await renderPng(target, scale, isClear)
            : new TextEncoder().encode(await renderSvg(target, isClear))
        files.push({ name: nameOf(target), data })
      }
      return window.duranva.exportFiles(format, files, mark)
    }, 'Exported to')

  const print = () =>
    run(async () => {
      const { width, height } = first!.bounds
      return window.duranva.print(await renderPages(targets, 'print'), width > height)
    }, 'Sent to the printer.')

  const option = (value: Source, label: string) => (
    <label key={value}>
      <input type="radio" name="source" checked={source === value} onChange={() => setSource(value)} />
      {label}
    </label>
  )

  return (
    <>
    <dialog ref={root} className="export-dialog" aria-labelledby="export-title" onClose={close}>
      <h2 id="export-title">Export or print</h2>
      <div className="export-preview">
        {!first && <p>There&apos;s nothing to export yet.</p>}
        {first && preview && <img src={preview} alt="Preview" />}
        {targets.length > 1 && <span>First of {targets.length} sections</span>}
      </div>
      <div className="export-options">
        <fieldset>
          <legend>What</legend>
          {selection.length > 0 && option('selection', 'Selection')}
          {pages.length > 0 && option('pages', pages.length === 1 ? 'The section' : `All ${pages.length} sections`)}
          {option('canvas', 'Whole canvas')}
        </fieldset>
        <fieldset>
          <legend>Format</legend>
          {formats.map(({ value, label, hint }) => (
            <label key={value}>
              <input type="radio" name="format" checked={format === value} onChange={() => setFormat(value)} />
              <span>
                <b>{label}</b>
                <small>{hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {format === 'png' && first && (
          <label>
            Size
            <select value={scale} onChange={(event) => setScale(Number(event.target.value))}>
              {scales.map((n) => (
                <option key={n} value={n}>
                  {n}× ({Math.round(first.bounds.width * n)} × {Math.round(first.bounds.height * n)} pixels)
                </option>
              ))}
            </select>
          </label>
        )}
        {(format === 'png' || format === 'svg') && (
          <label>
            <input type="checkbox" checked={transparent} onChange={(event) => setTransparent(event.target.checked)} />
            Transparent background
          </label>
        )}
        {format === 'tex' && (
          <fieldset>
            <legend>TikZ</legend>
            <label>
              <input type="checkbox" checked={isWhole} onChange={(event) => setWhole(event.target.checked)} />
              <span>
                A complete document
                <small>Otherwise it&apos;s a part to paste into yours</small>
              </span>
            </label>
            {!isWhole && (
              <label>
                <input type="checkbox" checked={fitsWidth} onChange={(event) => setFitsWidth(event.target.checked)} />
                As wide as the text around it
              </label>
            )}
            {hasPictures && <small>Pictures can&apos;t go in code, so there&apos;s an empty frame for each one.</small>}
          </fieldset>
        )}
        {scene.settings.marking && (
          <label>
            <input type="checkbox" checked={banners} onChange={(event) => setBanners(event.target.checked)} />
            Classification banners
          </label>
        )}
        {hasNotes && (
          <label>
            <input type="checkbox" checked={notes} onChange={(event) => setNotes(event.target.checked)} />
            Include sticky notes
          </label>
        )}
      </div>
      {problem && <p role="alert">{problem}</p>}
      <footer>
        <button type="button" onClick={close}>
          Cancel
        </button>
        {format === 'tex' ? (
          <>
            <button type="button" disabled={busy || !first} onClick={() => void copyCode()}>
              Copy code
            </button>
            <button type="button" disabled={busy || !first} onClick={() => void viewCode()}>
              View code
            </button>
          </>
        ) : (
          <button type="button" disabled={busy || !first} onClick={() => void print()}>
            Print
          </button>
        )}
        <button type="button" className="primary" disabled={busy || !first} onClick={() => void save()}>
          {busy ? 'Working…' : format === 'tex' ? 'Save to file' : 'Export'}
        </button>
      </footer>
    </dialog>
    {code !== null && <TikzDialog code={code} onClose={() => setCode(null)} onSave={saveCode} onAdded={close} />}
    </>
  )
}
