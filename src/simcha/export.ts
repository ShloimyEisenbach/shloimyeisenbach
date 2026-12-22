import { toCanvas } from 'html-to-image'
import { PDFDocument } from 'pdf-lib'
import { downloadBlob } from '@/lib/download'
import { DPI, type Template } from './types'

export type Format = 'png' | 'jpg' | 'pdf'

const waitImages = (node: HTMLElement) => Promise.all([...node.querySelectorAll('img')].map((i) => i.complete && i.naturalWidth ? i.decode().catch(() => {}) : new Promise((r) => { i.onload = i.onerror = r })))

/** iOS Safari tops out around 16.7 million canvas pixels. */
export const maxRatio = (t: Template) => Math.max(0.5, Math.min(2, Math.sqrt(16_000_000 / (t.width * t.height))))

/** Renders the full-size, non-interactive design node to a canvas. */
export async function renderCanvas(node: HTMLElement, t: Template, ratio: number) {
  await document.fonts?.ready
  await waitImages(node)
  const opts = { width: t.width, height: t.height, canvasWidth: t.width, canvasHeight: t.height, backgroundColor: '#ffffff', filter: (n: HTMLElement) => !(n.dataset && 'ui' in n.dataset) }
  // The first pass warms the font and image cache (Safari can miss fonts on the very first render).
  await toCanvas(node, { ...opts, pixelRatio: 0.1 })
  return toCanvas(node, { ...opts, pixelRatio: Math.min(ratio, maxRatio(t)) })
}

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not create the image'))), type, q))

export async function exportDesign(node: HTMLElement, t: Template, format: Format, ratio: number, name: string) {
  const canvas = await renderCanvas(node, t, ratio)
  const base = name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'simcha'
  if (format === 'png') return downloadBlob(await toBlob(canvas, 'image/png'), `${base}.png`)
  if (format === 'jpg') return downloadBlob(await toBlob(canvas, 'image/jpeg', 0.95), `${base}.jpg`)
  // PDF page at the design's print size (300 dpi), so it prints at the right size.
  const pdf = await PDFDocument.create()
  pdf.setTitle(base); pdf.setCreator('Simcha Studio · shloimyeisenbach.com')
  const img = await pdf.embedJpg(new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.96)).arrayBuffer()))
  const w = (t.width / DPI) * 72, h = (t.height / DPI) * 72
  pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h })
  downloadBlob(new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' }), `${base}.pdf`)
}
