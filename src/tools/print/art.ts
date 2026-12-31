/**
 * The designs shared by the printable tools (benchers, Shabbos sheets, place cards, table signs) and the RSVP pages.
 * Each one is a photo-like picture from Shloimy's design pack. The pictures are in public/designs:
 *   <id>.webp           5 × 7: the invitation, the table sign and the whole Shabbos sheet
 *   <id>-bencher.webp   a tall bencher cover: the same picture with its plain middle drawn out
 *   <id>-card.webp      a 3.5 × 2 place card
 * and a small "-s.webp" copy of each for the design picker.
 */
export type ThemeId = string
/** The pieces a picture can be used for. */
export type Piece = 'invitation' | 'bencher' | 'card' | 'sheet'
/** Where words can go without covering the picture: left, top, width and height, as parts of the whole. */
export type Area = [number, number, number, number]

export interface Theme {
  id: ThemeId; name: string
  /** On the picture: main words and accents. */
  ink: string; gold: string
  /** On plain paper: background, words, and one color for headings and lines. */
  paper: string; text: string; tint: string
  /** The picture's own main color, for backgrounds behind it. */
  base: string
  he: string; en: string
  /** A design is offered for a piece when it has an area for it. */
  areas: Partial<Record<Piece, Area>>
}

const FRANK = '"Frank Ruhl Libre Variable", serif', NOTO = '"Noto Serif Hebrew", "Frank Ruhl Libre Variable", serif'
const CORM = '"Cormorant Garamond", "Frank Ruhl Libre Variable", Georgia, serif', PLAY = '"Playfair Display", "Frank Ruhl Libre Variable", Georgia, serif', BODONI = '"Bodoni Moda", "Frank Ruhl Libre Variable", Georgia, serif'

export const THEMES: Theme[] = [
  { id: 'wedding-roses', name: 'Ivory roses', ink: '#56412e', gold: '#86652f', paper: '#f9f6f1', text: '#39332c', tint: '#86652f', base: '#ebdfcf', he: FRANK, en: CORM, areas: { invitation: [.12, .29, .76, .4], bencher: [.1, .22, .8, .47], card: [.17, .24, .64, .56] } },
  { id: 'wedding-marble', name: 'White marble', ink: '#544127', gold: '#8c6a2a', paper: '#fafaf9', text: '#39332c', tint: '#8c6a2a', base: '#efeeec', he: FRANK, en: BODONI, areas: { invitation: [.1, .25, .8, .58], bencher: [.1, .22, .8, .47], card: [.14, .16, .72, .7] } },
  { id: 'wedding-navy', name: 'Royal navy', ink: '#1d2d4c', gold: '#3a5488', paper: '#fbf8f6', text: '#39332c', tint: '#3a5488', base: '#f4e9df', he: NOTO, en: CORM, areas: { invitation: [.17, .2, .68, .5], bencher: [.17, .2, .68, .56], card: [.16, .18, .66, .64] } },
  { id: 'vort', name: 'Burgundy', ink: '#6d2636', gold: '#8c2f43', paper: '#fbf7f1', text: '#39332c', tint: '#8c2f43', base: '#f4e3d0', he: FRANK, en: PLAY, areas: { invitation: [.18, .15, .7, .54], bencher: [.1, .22, .8, .47], card: [.1, .28, .78, .62] } },
  { id: 'tenoyim', name: 'Silver & olive', ink: '#49513e', gold: '#667049', paper: '#faf8f4', text: '#39332c', tint: '#667049', base: '#f0e6db', he: FRANK, en: CORM, areas: { invitation: [.14, .13, .68, .46], bencher: [.13, .18, .7, .52], card: [.14, .3, .68, .62] } },
  { id: 'bar-mitzvah', name: 'Bar mitzvah', ink: '#172d50', gold: '#2f4f86', paper: '#fcf9f6', text: '#39332c', tint: '#2f4f86', base: '#f5eae0', he: NOTO, en: CORM, areas: { invitation: [.15, .13, .72, .42], bencher: [.13, .16, .72, .52], card: [.12, .28, .74, .62] } },
  { id: 'bas-mitzvah', name: 'Lavender', ink: '#5d4069', gold: '#80559a', paper: '#f9f7fa', text: '#39332c', tint: '#80559a', base: '#ede4ef', he: FRANK, en: CORM, areas: { invitation: [.1, .33, .8, .33], bencher: [.1, .22, .8, .47], card: [.2, .2, .62, .6] } },
  { id: 'bris', name: 'Powder blue', ink: '#254764', gold: '#33658f', paper: '#f7f9fb', text: '#39332c', tint: '#33658f', base: '#e3ebf3', he: FRANK, en: CORM, areas: { invitation: [.14, .12, .72, .46], bencher: [.1, .22, .8, .47], card: [.14, .26, .74, .64] } },
  { id: 'baby-girl', name: 'Pink peonies', ink: '#874b58', gold: '#a65467', paper: '#fdfaf7', text: '#39332c', tint: '#a65467', base: '#f9eee5', he: FRANK, en: PLAY, areas: { invitation: [.08, .2, .84, .28], bencher: [.1, .22, .8, .47], card: [.16, .36, .8, .56] } },
  { id: 'pidyon-haben', name: 'Champagne', ink: '#5e4932', gold: '#836434', paper: '#fbf7f2', text: '#39332c', tint: '#836434', base: '#f1e3d3', he: FRANK, en: CORM, areas: { invitation: [.14, .13, .7, .46], bencher: [.13, .18, .7, .5], card: [.13, .3, .68, .6] } },
  { id: 'upsherin', name: 'Upsherin', ink: '#354e38', gold: '#5f6f35', paper: '#fcf9f4', text: '#39332c', tint: '#5f6f35', base: '#f6eada', he: FRANK, en: CORM, areas: { invitation: [.13, .1, .74, .44], bencher: [.1, .22, .8, .47], card: [.1, .24, .8, .66] } },
  { id: 'sheva-brachos', name: 'Rose velvet', ink: '#683846', gold: '#8f4a60', paper: '#faf2eb', text: '#39332c', tint: '#8f4a60', base: '#eed3b8', he: FRANK, en: CORM, areas: { invitation: [.16, .12, .74, .43], bencher: [.1, .22, .8, .47], card: [.16, .22, .76, .68] } },
  { id: 'siyum', name: 'Siyum', ink: '#5b3025', gold: '#8a4434', paper: '#fdf8f2', text: '#39332c', tint: '#8a4434', base: '#f9e6d1', he: NOTO, en: CORM, areas: { invitation: [.15, .15, .68, .44], bencher: [.14, .18, .76, .5], card: [.14, .22, .7, .68] } },
  { id: 'black-platinum', name: 'Black velvet', ink: '#2a2929', gold: '#6b655d', paper: '#f8f5f1', text: '#39332c', tint: '#6b655d', base: '#e9ded0', he: NOTO, en: CORM, areas: { invitation: [.14, .16, .68, .62], bencher: [.16, .13, .68, .72], card: [.13, .15, .72, .7] } },
  { id: 'teal-silk', name: 'Emerald silk', ink: '#115451', gold: '#1b7a72', paper: '#fcfaf7', text: '#39332c', tint: '#1b7a72', base: '#f5eee4', he: FRANK, en: PLAY, areas: { invitation: [.1, .2, .68, .5], bencher: [.1, .26, .74, .46], card: [.14, .14, .68, .72] } },
  { id: 'shabbos', name: 'Shabbos', ink: '#382d24', gold: '#836434', paper: '#f8f5f0', text: '#39332c', tint: '#836434', base: '#e9dccc', he: FRANK, en: CORM, areas: { invitation: [.08, .07, .7, .6], sheet: [.08, .07, .7, .6] } },
  { id: 'havdalah', name: 'Havdalah', ink: '#172b48', gold: '#2f4f86', paper: '#faf6f0', text: '#39332c', tint: '#2f4f86', base: '#efe1cc', he: FRANK, en: CORM, areas: { sheet: [.12, .06, .76, .46] } },
  { id: 'rosh-chodesh', name: 'Rosh Chodesh', ink: '#223749', gold: '#35618c', paper: '#fcf8f3', text: '#39332c', tint: '#35618c', base: '#f5e8d5', he: FRANK, en: CORM, areas: { sheet: [.09, .06, .82, .5] } },
  { id: 'selichos', name: 'Selichos', ink: '#353d29', gold: '#5a6b34', paper: '#faf5ec', text: '#39332c', tint: '#5a6b34', base: '#efddbe', he: FRANK, en: CORM, areas: { sheet: [.16, .06, .76, .5] } },
  { id: 'rosh-hashanah', name: 'Rosh Hashanah', ink: '#60232f', gold: '#a03a45', paper: '#fcf5ec', text: '#39332c', tint: '#a03a45', base: '#f5debe', he: FRANK, en: CORM, areas: { sheet: [.16, .1, .76, .42] } },
  { id: 'yom-kippur', name: 'Yom Kippur', ink: '#413c34', gold: '#726752', paper: '#fcf8f5', text: '#39332c', tint: '#726752', base: '#f5e9dc', he: FRANK, en: CORM, areas: { sheet: [.09, .06, .82, .55] } },
  { id: 'sukkos', name: 'Sukkos', ink: '#344936', gold: '#4a7340', paper: '#fcf8f2', text: '#39332c', tint: '#4a7340', base: '#f5e8d3', he: FRANK, en: CORM, areas: { sheet: [.1, .1, .8, .5] } },
  { id: 'hoshana-rabbah', name: 'Hoshana Rabbah', ink: '#30533a', gold: '#44754a', paper: '#f9f6ef', text: '#39332c', tint: '#44754a', base: '#eadfc9', he: FRANK, en: CORM, areas: { sheet: [.07, .12, .6, .68] } },
  { id: 'simchas-torah', name: 'Simchas Torah', ink: '#23395a', gold: '#7f611f', paper: '#fcf8f3', text: '#39332c', tint: '#7f611f', base: '#f6e9d6', he: FRANK, en: CORM, areas: { sheet: [.1, .1, .55, .57] } },
  { id: 'chanukah', name: 'Chanukah', ink: '#172f4d', gold: '#2d5a8c', paper: '#fbf8f2', text: '#39332c', tint: '#2d5a8c', base: '#f3e6d2', he: FRANK, en: CORM, areas: { sheet: [.09, .05, .82, .48] } },
  { id: 'tu-bishvat', name: 'Tu Bishvat', ink: '#465338', gold: '#75632a', paper: '#fcf6ef', text: '#39332c', tint: '#75632a', base: '#f6e2c7', he: FRANK, en: CORM, areas: { sheet: [.13, .1, .74, .41] } },
  { id: 'purim', name: 'Purim', ink: '#6d2635', gold: '#98323f', paper: '#fbf6ef', text: '#39332c', tint: '#98323f', base: '#f4e2c6', he: FRANK, en: CORM, areas: { sheet: [.09, .05, .82, .49] } },
  { id: 'pesach', name: 'Pesach', ink: '#423229', gold: '#855a32', paper: '#fbf8f2', text: '#39332c', tint: '#855a32', base: '#f3e6d3', he: FRANK, en: CORM, areas: { sheet: [.09, .05, .82, .47] } },
  { id: 'lag-baomer', name: 'Lag Baomer', ink: '#6b3922', gold: '#a3511b', paper: '#fdf8ef', text: '#39332c', tint: '#a3511b', base: '#fae6c8', he: FRANK, en: CORM, areas: { sheet: [.1, .16, .8, .44] } },
  { id: 'shavuos', name: 'Shavuos', ink: '#324e39', gold: '#47744e', paper: '#fcfaf7', text: '#39332c', tint: '#47744e', base: '#f6efe4', he: FRANK, en: CORM, areas: { sheet: [.09, .05, .82, .46] } },
  { id: 'tisha-bav', name: 'Tisha B’Av', ink: '#3e3933', gold: '#6f6658', paper: '#fdf9f5', text: '#39332c', tint: '#6f6658', base: '#f9ecde', he: FRANK, en: CORM, areas: { sheet: [.09, .06, .82, .57] } },
  { id: 'general-shul', name: 'Grand shul', ink: '#4a3426', gold: '#855630', paper: '#fbf6ef', text: '#39332c', tint: '#855630', base: '#f2e1c6', he: FRANK, en: CORM, areas: { invitation: [.16, .15, .68, .66], sheet: [.16, .15, .68, .66] } },
  { id: 'shiur', name: 'Study hall', ink: '#543a27', gold: '#855630', paper: '#f7eee4', text: '#39332c', tint: '#855630', base: '#e3c5a1', he: FRANK, en: CORM, areas: { sheet: [.23, .1, .67, .6] } },
]
export const themesFor = (piece: Piece) => THEMES.filter((t) => t.areas[piece])
/** The design by this name, or the first one that suits the piece: a saved choice can be older than the list. */
export const themeFor = (id: string, piece: Piece): Theme => { const list = themesFor(piece); return list.find((t) => t.id === id) ?? list[0] }

/** The address of a design's picture for a piece. `small` is the light copy, for pickers and blurred backgrounds. */
export const artUrl = (id: ThemeId, piece: Piece, small = false) => `/designs/${id}${piece === 'bencher' || piece === 'card' ? `-${piece}` : ''}${small ? '-s' : ''}.webp`
