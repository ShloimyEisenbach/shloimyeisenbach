import { toPng } from 'html-to-image'
import { PDFDocument } from 'pdf-lib'
import { currentToolName, logEvent } from './analytics'

export function downloadBlob(blob: Blob, filename: string) {
  // Only the tool and file type are recorded: file names can contain people's names.
  logEvent('download', `${currentToolName()} ${(filename.split('.').pop() || '').toUpperCase()}`.trim())
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export const downloadText = (text: string, filename: string, type = 'text/plain') => downloadBlob(new Blob([text], { type }), filename)
export const downloadJson = (data: unknown, filename: string) => downloadText(JSON.stringify(data, null, 2), filename, 'application/json')

export async function dataUrlToBlob(url: string): Promise<Blob> {
  const m = url.match(/^data:([^;,]+)?(;base64)?,(.*)$/s)
  if (!m) return (await fetch(url)).blob()
  const mime = m[1] || 'application/octet-stream'
  if (!m[2]) return new Blob([decodeURIComponent(m[3])], { type: mime })
  const bin = atob(m[3]); const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

/** Render a DOM node to a high-resolution PNG. */
export async function nodeToPng(node: HTMLElement, pixelRatio = 3): Promise<string> {
  await document.fonts?.ready
  return toPng(node, { pixelRatio, cacheBust: true, style: { margin: '0', borderRadius: '0', boxShadow: 'none' } })
}

export async function exportNodePng(node: HTMLElement, filename: string, pixelRatio = 3) {
  downloadBlob(await dataUrlToBlob(await nodeToPng(node, pixelRatio)), filename)
}

/** PDF with the rendered node on a page sized to it (points). */
export async function exportNodePdf(node: HTMLElement, filename: string, pixelRatio = 3, pageSize?: [number, number]) {
  const png = await nodeToPng(node, pixelRatio)
  const pdf = await PDFDocument.create()
  const img = await pdf.embedPng(png)
  const [w, h] = pageSize ?? [node.offsetWidth * 0.75, node.offsetHeight * 0.75]
  const page = pdf.addPage([w, h])
  page.drawImage(img, { x: 0, y: 0, width: w, height: h })
  downloadBlob(new Blob([await pdf.save() as BlobPart], { type: 'application/pdf' }), filename)
}

export function readFileAsDataUrl(f: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(r.error); r.readAsDataURL(f) })
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
}
