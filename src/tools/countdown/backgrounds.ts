import data from './backgrounds.json'

/**
 * Shloimy's photo backgrounds. backgrounds.json is the one list of them: names, pictures, colors and the empty
 * area for the words (safeArea, as fractions of the whole picture). Pictures: public/countdown/bg and /thumb.
 */
export type Box = { x: number; y: number; width: number; height: number }
export interface Background {
  id: string; category: string; name: string; image: string; thumb: string; width: number; height: number
  textColor: string; accentColor: string; fallback: string; safeArea: Box; backgroundPosition: string; titleFont: string; digitFont: string
}
export const BACKGROUNDS: Background[] = data.backgrounds
export const BACKGROUND_GROUPS = [['wedding', 'Wedding'], ['occasion', 'Simcha'], ['birthday', 'Birthday']] as const
export type BackgroundGroup = (typeof BACKGROUND_GROUPS)[number][0]
export const findBackground = (id: unknown) => BACKGROUNDS.find((b) => b.id === id)

/** The background a new countdown starts with, until its maker picks one. */
const FOR_EVENT: Record<string, string> = {
  wedding: 'ivory-roses', engagement: 'sapphire-silver', 'bar-mitzvah': 'jerusalem-stone', 'bat-mitzvah': 'rose-gold',
  birthday: 'champagne-cake', party: 'wine-greenery', vacation: 'jerusalem-stone', custom: 'emerald-velvet',
}
export const backgroundFor = (event: string) => findBackground(FOR_EVENT[event]) ?? BACKGROUNDS[0]

const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

/** Color for the small heading: the design's accent, or its text color where the accent is too faint to read small. */
export const headingColor = (b: Background, fg: string, accent: string) => (accent === b.accentColor && contrast(accent, b.fallback) < 4.5 ? fg : accent)

/**
 * Where the words go on a W×H card, in pixels: the picture's empty area after the picture is cropped to cover the card.
 * Tall cards only show the clear middle of the picture, so there the words may use more of its height.
 */
export function textBox(b: Pick<Background, 'width' | 'height' | 'safeArea'>, W: number, H: number, roomy = false): Box {
  const scale = Math.max(W / b.width, H / b.height), w = b.width * scale, h = b.height * scale
  const left = (W - w) / 2, top = (H - h) / 2
  const tall = W / H < 1.1
  const s = b.safeArea
  const y0 = roomy ? 0.07 : tall ? 0.11 : s.y, y1 = roomy ? 0.93 : tall ? 0.84 : s.y + s.height
  const pad = Math.max(16, W * 0.06), padY = Math.max(14, H * 0.05)
  const x = Math.max(pad, left + s.x * w), right = Math.min(W - pad, left + (s.x + s.width) * w)
  const y = Math.max(padY, top + y0 * h), bottom = Math.min(H - padY, top + y1 * h)
  return { x, y, width: right - x, height: bottom - y }
}
