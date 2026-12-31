/** Simcha Studio: plain data shared by the gallery, the editor and the admin. */

export type Lang = 'he' | 'yi' | 'en'
export const LANG_LABELS: Record<Lang, string> = { he: 'עברית', yi: 'אידיש', en: 'English' }

interface LayerBase {
  id: string
  /** Name shown in the editor ("Bride's name"). */
  label?: string
  /** Centre of the element, as a percentage of the design's width and height. */
  x: number
  y: number
  /** Box width, as a percentage of the design's width. */
  w: number
  rot?: number
  opacity?: number
  /** Visitors can't move or delete it (they can still edit the text). */
  locked?: boolean
}

export interface TextLayer extends LayerBase {
  type: 'text'
  text: string
  font: string
  /** Font size in pixels at the design's full size. */
  size: number
  color: string
  align: 'center' | 'right' | 'left'
  bold?: boolean
  italic?: boolean
  /** Line height (multiple of the size). */
  lh?: number
  /** Letter spacing in em. */
  ls?: number
  dir?: 'rtl' | 'ltr' | 'auto'
  shadow?: boolean
  upper?: boolean
  /** The site credit on the side: its words and place never change; only its look can. */
  brand?: boolean
  /** For the site credit: its colour follows the background (white on dark, dark on light). */
  autoColor?: boolean
}

export interface ImageLayer extends LayerBase {
  type: 'image'
  /** An image URL, or "art:<name>:<palette>" for built-in ornaments. */
  src: string
}

export type Layer = TextLayer | ImageLayer

export interface Template {
  id: string
  slug: string
  title: string
  /** The same design in other languages has the same name here. */
  design?: string
  category: string
  lang: Lang
  /** Design size in pixels (1500 × 2100 is 5 × 7 inches at 300 dpi). */
  width: number
  height: number
  /** An image URL, or "art:<name>:<palette>" for built-in artwork. */
  background: string
  layers: Layer[]
  /** Optional finished picture for the gallery; otherwise the design itself is drawn. */
  preview?: string | null
  published: boolean
  sort: number
  source: 'starter' | 'db'
}

export interface Category { id: string; name: string; name_he: string; sort: number; enabled: boolean }

export interface FontDef {
  id: string
  label: string
  /** CSS font-family value. */
  family: string
  script: 'he' | 'en'
  /** Uploaded fonts only. */
  url?: string
}

export const DPI = 300
export const uid = () => Math.random().toString(36).slice(2, 9)
export const isText = (l: Layer): l is TextLayer => l.type === 'text'
