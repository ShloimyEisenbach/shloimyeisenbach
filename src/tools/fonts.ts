import '@fontsource/playfair-display/400.css'
import '@fontsource/playfair-display/700.css'
import '@fontsource/playfair-display/400-italic.css'
import '@fontsource/great-vibes/400.css'
import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource-variable/heebo'
import '@fontsource-variable/frank-ruhl-libre'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/inter'

export const FONTS: { id: string; label: string; family: string }[] = [
  { id: 'playfair', label: 'Playfair (classic serif)', family: '"Playfair Display", Georgia, serif' },
  { id: 'cormorant', label: 'Cormorant (elegant)', family: '"Cormorant Garamond", Georgia, serif' },
  { id: 'script', label: 'Great Vibes (script)', family: '"Great Vibes", cursive' },
  { id: 'fraunces', label: 'Fraunces (soft serif)', family: '"Fraunces Variable", Georgia, serif' },
  { id: 'inter', label: 'Inter (modern)', family: '"Inter Variable", system-ui, sans-serif' },
  { id: 'frank', label: 'Frank Ruhl (Hebrew serif)', family: '"Frank Ruhl Libre Variable", "Times New Roman", serif' },
  { id: 'heebo', label: 'Heebo (Hebrew sans)', family: '"Heebo Variable", system-ui, sans-serif' },
]
export const fontFamily = (id: string) => (FONTS.find((f) => f.id === id) || FONTS[0]).family
export const HEBREW_FONT = '"Frank Ruhl Libre Variable", "Heebo Variable", serif'

export const hasHebrew = (s: string) => /[֐-׿]/.test(s)
