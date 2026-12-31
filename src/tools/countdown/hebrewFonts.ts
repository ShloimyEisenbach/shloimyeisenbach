import '@/simcha/fonts.css'
import '@fontsource/gveret-levin'
import '@fontsource/noto-rashi-hebrew/400.css'
import '@fontsource/noto-rashi-hebrew/700.css'
import { HEBREW_FONT } from '../fonts'

/**
 * Hebrew and Yiddish lettering for countdowns. `show` is for the names and the opening line, `text` for the small
 * lines (a decorative letter is hard to read small). `size` evens out fonts that are drawn larger or smaller.
 */
export interface HebrewFont { id: string; label: string; show: string; text: string; size: number }
const KETER = `"Keter YG", ${HEBREW_FONT}`
export const HEBREW_FONTS: HebrewFont[] = [
  { id: 'keter', label: 'Classic', show: KETER, text: KETER, size: 1.12 },
  { id: 'stam', label: 'Sofer', show: `"Stam Ashkenaz CLM", ${KETER}`, text: KETER, size: 1.12 },
  { id: 'farissol', label: 'Flowing', show: `"Farissol CLM", ${KETER}`, text: KETER, size: 1.28 },
  { id: 'levin', label: 'Handwritten', show: `"Gveret Levin", ${KETER}`, text: KETER, size: 1.05 },
  { id: 'rashi', label: 'Rashi', show: `"Noto Rashi Hebrew", ${KETER}`, text: KETER, size: 1.05 },
  { id: 'frank', label: 'Book', show: HEBREW_FONT, text: HEBREW_FONT, size: 1 },
  { id: 'heebo', label: 'Modern', show: `"Heebo Variable", ${HEBREW_FONT}`, text: `"Heebo Variable", ${HEBREW_FONT}`, size: 0.95 },
]
export const hebrewFont = (id: string) => HEBREW_FONTS.find((f) => f.id === id) ?? HEBREW_FONTS[0]
