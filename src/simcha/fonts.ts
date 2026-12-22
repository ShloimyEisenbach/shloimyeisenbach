import '@/tools/fonts'
import './fonts.css'
import '@fontsource/suez-one'
import '@fontsource/secular-one'
import '@fontsource/david-libre/400.css'
import '@fontsource/david-libre/700.css'
import '@fontsource/bellefair'
import '@fontsource/karantina/400.css'
import '@fontsource/karantina/700.css'
import '@fontsource/amatic-sc/400.css'
import '@fontsource/amatic-sc/700.css'
import '@fontsource/noto-rashi-hebrew/400.css'
import '@fontsource/noto-rashi-hebrew/700.css'
import '@fontsource/miriam-libre/400.css'
import '@fontsource/miriam-libre/700.css'
import '@fontsource/rubik/400.css'
import '@fontsource/rubik/700.css'
import '@fontsource/assistant/400.css'
import '@fontsource/assistant/700.css'
import '@fontsource/alef/400.css'
import '@fontsource/alef/700.css'
import '@fontsource/noto-serif-hebrew/400.css'
import '@fontsource/noto-serif-hebrew/700.css'
import '@fontsource/cinzel/400.css'
import '@fontsource/cinzel/700.css'
import '@fontsource/pinyon-script'
import '@fontsource/parisienne'
import '@fontsource/eb-garamond/400.css'
import '@fontsource/eb-garamond/400-italic.css'
import '@fontsource/eb-garamond/700.css'
import type { FontDef } from './types'

const he = (id: string, label: string, family: string): FontDef => ({ id, label, family: `"${family}", "Frank Ruhl Libre Variable", serif`, script: 'he' })
const en = (id: string, label: string, family: string, fallback = 'Georgia, serif'): FontDef => ({ id, label, family: `"${family}", "Noto Serif Hebrew", ${fallback}`, script: 'en' })

/** Free, openly licensed fonts that ship with the site. Uploaded fonts are added from the admin. */
export const BUILT_IN_FONTS: FontDef[] = [
  he('frank', 'פרנק רוהל · Frank Ruhl', 'Frank Ruhl Libre Variable'),
  he('david', 'דוד · David Libre', 'David Libre'),
  he('keter', 'כתר · Keter YG', 'Keter YG'),
  he('stam', 'סת״ם אשכנז · Stam', 'Stam Ashkenaz CLM'),
  he('farissol', 'פריסול · Farissol', 'Farissol CLM'),
  he('spht', 'בלוק · Looks Like S’pht', 'Looks Like Spht'),
  he('noto-serif', 'נוטו סריף · Noto Serif', 'Noto Serif Hebrew'),
  he('rashi', 'כתב רש״י · Rashi', 'Noto Rashi Hebrew'),
  he('bellefair', 'בלפייר · Bellefair', 'Bellefair'),
  he('suez', 'סואץ · Suez One', 'Suez One'),
  he('secular', 'סקולר · Secular One', 'Secular One'),
  he('noga', 'נגה · Hc Noga', 'Hc Noga'),
  he('avshalom', 'אבשלום · Hc Avshalom', 'Hc Avshalom'),
  he('noot', 'נוט · Noot', 'Noot'),
  he('yamsuf', 'ים סוף · Yam Suf', 'Yam Suf'),
  he('karantina', 'קרנטינה · Karantina', 'Karantina'),
  he('amatic', 'אמטיק · Amatic', 'Amatic SC'),
  he('miriam', 'מרים · Miriam Libre', 'Miriam Libre'),
  he('alef', 'אלף · Alef', 'Alef'),
  he('assistant', 'אסיסטנט · Assistant', 'Assistant'),
  he('rubik', 'רוביק · Rubik', 'Rubik'),
  he('heebo', 'היבו · Heebo', 'Heebo Variable'),
  en('playfair', 'Playfair Display', 'Playfair Display'),
  en('cormorant', 'Cormorant Garamond', 'Cormorant Garamond'),
  en('garamond', 'EB Garamond', 'EB Garamond'),
  en('bodoni', 'Bodoni Moda', 'Bodoni Moda'),
  en('cinzel', 'Cinzel', 'Cinzel'),
  en('vibes', 'Great Vibes (script)', 'Great Vibes', 'cursive'),
  en('pinyon', 'Pinyon Script', 'Pinyon Script', 'cursive'),
  en('parisienne', 'Parisienne (script)', 'Parisienne', 'cursive'),
  en('fraunces', 'Fraunces', 'Fraunces Variable'),
  en('inter', 'Inter (modern)', 'Inter Variable', 'system-ui, sans-serif'),
]

/** Uploaded fonts become @font-face rules in a style tag, so downloads embed them like the built-in ones. */
export function registerFonts(fonts: FontDef[]) {
  const css = fonts.filter((f) => f.url).map((f) => `@font-face{font-family:"sf-${f.id}";src:url("${f.url!.replace(/"/g, '')}");font-display:swap}`).join('\n')
  let tag = document.getElementById('simcha-fonts') as HTMLStyleElement | null
  if (!tag) { tag = document.createElement('style'); tag.id = 'simcha-fonts'; document.head.appendChild(tag) }
  if (tag.textContent !== css) tag.textContent = css
}

export const uploadedFamily = (id: string, script: 'he' | 'en') => `"sf-${id}", ${script === 'he' ? '"Frank Ruhl Libre Variable", serif' : 'Georgia, serif'}`

export function fontCss(fonts: FontDef[], id: string) {
  return (fonts.find((f) => f.id === id) ?? BUILT_IN_FONTS[0]).family
}
