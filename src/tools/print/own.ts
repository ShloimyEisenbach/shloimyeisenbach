import type { Theme } from './art'

/** The pieces a picture can be made for. The sizes to design at are in scripts/design-guides.mjs. */
export type Piece = 'invitation' | 'envelope' | 'bencher' | 'bencher-back' | 'shabbos-sheet' | 'place-card' | 'table-sign'
export interface OwnTheme extends Theme { files: Partial<Record<Piece, string>> }

/**
 * Designs made as pictures (in Canva, for example) instead of drawn in code.
 * To add one: put its pictures in public/designs/, and add a line here with its colors and typefaces. Nothing else changes.
 * A design shows only in the tools it has a picture for. Two pictures stand in when missing: an invitation and a table sign
 * are the same size, so either serves both, and the back of a bencher uses the mirrored cover.
 *
 * { id: 'my-roses', name: 'Roses', ink: '#4b2835', gold: '#a5607a', paper: '#ffffff', text: '#4b2835', tint: '#a5607a', base: '#f7e6ea', he: '"Frank Ruhl Libre Variable", serif', en: '"Cormorant Garamond", serif',
 *   files: { invitation: '/designs/my-roses-invitation.webp' } }
 */
export const OWN: OwnTheme[] = []

export function ownPicture(t: OwnTheme, piece?: Piece): string | undefined {
  const f = t.files
  if (piece === 'invitation' || piece === 'table-sign') return f[piece] ?? f[piece === 'invitation' ? 'table-sign' : 'invitation']
  return piece ? f[piece] : undefined
}
