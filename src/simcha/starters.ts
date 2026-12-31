import { ornamentSrc } from './art'
import { PACK_TEMPLATES } from './pack'
import { PHOTO_TEMPLATES } from './photo'
import type { Category, ImageLayer, Lang, Template, TextLayer } from './types'

/** Categories that ship with the site. The admin can rename, hide, reorder and add more. */
export const STARTER_CATEGORIES: Category[] = [
  ['wedding', 'Wedding', 'חתונה'], ['vort', 'Vort & Engagement', 'ווארט · אירוסין'], ['lchaim', 'L’chaim', 'לחיים'], ['tenoyim', 'Tenoyim', 'תנאים'],
  ['sheva-brachos', 'Sheva Brachos', 'שבע ברכות'], ['vach-nacht', 'Vach Nacht', 'וואך נאכט'], ['bris', 'Bris', 'ברית מילה'], ['shalom-zachor', 'Shalom Zachor', 'שלום זכר'],
  ['kiddush', 'Kiddush', 'קידוש'], ['baby-boy', 'Baby Boy', 'נולד בן'], ['baby-girl', 'Baby Girl', 'נולדה בת'], ['pidyon-haben', 'Pidyon Haben', 'פדיון הבן'],
  ['upsherin', 'Upsherin', 'חלאקה'], ['bar-mitzvah', 'Bar Mitzvah', 'בר מצוה'], ['bas-mitzvah', 'Bas Mitzvah', 'בת מצוה'], ['siyum', 'Siyum', 'סיום מסכת'],
  ['sefer-torah', 'Hachnosas Sefer Torah', 'הכנסת ספר תורה'], ['chanukas-habayis', 'Chanukas Habayis', 'חנוכת הבית'], ['seudas-hodaah', 'Seudas Hodaah', 'סעודת הודאה'], ['melave-malka', 'Melave Malka', 'מלוה מלכה'],
  ['vach-bris', 'Vach Nacht & Bris', 'וואך נאכט וברית'], ['bas-nacht', 'Bas Nacht', 'בת נאכט'], ['bavarfen', 'Bavarfen', 'באווארפן'], ['birthday', 'Birthday', 'יום הולדת'], ['anniversary', 'Anniversary', 'יום נישואין'],
  ['simcha', 'Any Simcha', 'שמחה'], ['sympathy', 'Shiva & Condolence', 'ניחום אבלים'],
].map(([id, name, name_he], sort) => ({ id, name, name_he, sort, enabled: true }))

let n = 0
type Opts = Partial<TextLayer>
const T = (label: string, text: string, y: number, size: number, font: string, color: string, o: Opts = {}): TextLayer =>
  ({ id: `t${n++}`, type: 'text', label, text, x: 50, y, w: 78, size, font, color, align: 'center', lh: 1.3, ...o })
const O = (name: string, palette: string, y: number, w: number, x = 50): ImageLayer => ({ id: `o${n++}`, type: 'image', label: 'Ornament', src: ornamentSrc(name, palette), x, y, w })

const tpl = (slug: string, title: string, category: string, lang: Lang, background: string, layers: (TextLayer | ImageLayer)[]): Template =>
  ({ id: `starter-${slug}`, slug, title, category, lang, width: 1500, height: 2100, background, layers, published: true, sort: 1000, source: 'starter' })

// Colours used often
const INK = '#3b2f22', GOLD = '#a47c32', CREAM = '#f5ecd7', GOLDL = '#d9bd73', DARK = '#2e2418'

/** Designs drawn in code (art.ts). */
const DRAWN_TEMPLATES: Template[] = [
  tpl('wedding-classic-he', 'חתונה · מסגרת זהב', 'wedding', 'he', 'art:classic:ivory', [
    T('Top', 'בס״ד', 10.4, 34, 'frank', INK, { w: 20 }),
    T('Opening', 'בשבח והודיה להשי״ת', 14.8, 54, 'frank', GOLD),
    T('Invitation', 'הננו מתכבדים להזמינכם להשתתף בשמחת\nנישואי צאצאינו היקרים', 21, 54, 'frank', INK),
    T('Groom title', 'החתן', 28.5, 44, 'frank', GOLD),
    T('Groom', 'יעקב יוסף נ״י', 33.5, 118, 'keter', INK),
    T('And', 'עב״ג', 39.5, 44, 'frank', GOLD),
    T('Bride title', 'הכלה', 43.5, 44, 'frank', GOLD),
    T('Bride', 'חנה רחל תחי׳', 48.5, 118, 'keter', INK),
    O('divider', 'ivory', 56, 34),
    T('Date', 'שתתקיים אי״ה בשעטומ״צ\nביום רביעי פרשת מצורע, ז׳ ניסן תשפ״ז', 62.5, 52, 'frank', INK),
    T('Time', 'קבלת פנים: 6:30 · החופה: 7:30', 70, 50, 'frank', GOLD, { bold: true }),
    T('Place', 'באולמי ״ארמון הוד״, רחוב הרצל 12, בני ברק', 75.5, 48, 'frank', INK),
    T('Groom parents', 'הורי החתן\nמשה ורחל כהן', 86, 44, 'frank', INK, { x: 70, w: 36 }),
    T('Bride parents', 'הורי הכלה\nאברהם ולאה לוי', 86, 44, 'frank', INK, { x: 30, w: 36 }),
  ]),

  tpl('wedding-arch-en', 'Wedding · Jerusalem Arch', 'wedding', 'en', 'art:arch:emerald', [
    T('Opening', 'With gratitude to Hashem', 22, 50, 'cormorant', '#6b5a3a', { italic: true }),
    T('Invitation', 'together with their families', 27, 46, 'cormorant', DARK, { upper: true, ls: 0.12 }),
    T('Bride', 'Chana Rochel', 36, 150, 'vibes', '#8a6a2e'),
    T('And', '&', 43.5, 90, 'cormorant', DARK),
    T('Groom', 'Yaakov Yosef', 51, 150, 'vibes', '#8a6a2e'),
    T('Request', 'request the honor of your presence\nat their marriage', 60, 48, 'cormorant', DARK),
    O('divider', 'ivory', 67, 30),
    T('Date', 'Wednesday, April 14, 2027\n7 Nissan 5787', 73, 52, 'cormorant', DARK, { bold: true }),
    T('Time', 'Reception 6:30 · Chuppah 7:30', 80, 44, 'cormorant', '#6b5a3a', { upper: true, ls: 0.08 }),
    T('Place', 'The Grand Ballroom\n120 Main Street, Brooklyn', 86.5, 44, 'cormorant', DARK),
  ]),

  tpl('vort-en', 'Vort · Watercolor', 'vort', 'en', 'art:watercolor:sky', [
    T('Opening', 'With gratitude to Hashem', 15, 48, 'cormorant', '#23415e', { italic: true }),
    T('Announcement', 'we are delighted to announce\nthe engagement of our children', 21.5, 50, 'cormorant', '#23415e'),
    T('Names', 'Rivky\n&\nShmuli', 39, 140, 'pinyon', '#3f6f9c', { lh: 1.05 }),
    O('divider', 'sky', 55, 30),
    T('Heading', 'PLEASE JOIN US FOR A VORT', 61, 50, 'cinzel', '#23415e', { ls: 0.06 }),
    T('Date', 'Sunday evening, January 3, 2027\n8:00 – 11:00 pm', 68.5, 50, 'cormorant', '#23415e', { bold: true }),
    T('Place', 'at the home of the Friedman family\n1450 East 12th Street, Brooklyn', 77, 46, 'cormorant', '#23415e'),
    T('Families', 'The Friedman and Gold families', 86, 44, 'cormorant', '#3f6f9c', { italic: true }),
  ]),

  tpl('lchaim-yi', 'לחיים · דעקא', 'lchaim', 'yi', 'art:deco:navy', [
    T('Top', 'ב״ה', 9, 38, 'frank', GOLDL, { x: 84, w: 12 }),
    T('Opening', 'מיט שבח והודאה צום אייבערשטן', 20, 52, 'frank', CREAM),
    T('Heading', 'לחיים', 31, 220, 'stam', GOLDL),
    T('Invitation', 'לאדענען מיר אייך הערצליך איין\nצו דער לחיים פון אונזערע קינדער', 42, 54, 'frank', CREAM),
    T('Names', 'ישראל מאיר נ״י\nמיט\nפעסיל תחי׳', 55, 84, 'keter', GOLDL, { lh: 1.2 }),
    T('Date', 'היינט ביי נאכט, זונטאג פרשת וארא', 70, 50, 'frank', CREAM),
    T('Time', 'פון 8:00 ביז 11:00', 75, 50, 'frank', GOLDL, { bold: true }),
    T('Place', 'אין אונזער היים, 52 לי עוועניו', 80, 48, 'frank', CREAM),
    T('Families', 'משפחת שווארץ · משפחת גרין', 87, 46, 'frank', GOLDL),
  ]),

  tpl('tenoyim-he', 'תנאים · כתר', 'tenoyim', 'he', 'art:crown:burgundy', [
    T('Top', 'בס״ד', 16, 36, 'frank', GOLDL, { x: 84, w: 12 }),
    T('Opening', 'בשבח והודיה להשי״ת', 24.5, 52, 'frank', CREAM),
    T('Invitation', 'הננו מתכבדים להזמינכם להשתתף בשמחת', 29.5, 50, 'frank', CREAM),
    T('Heading', 'כתיבת התנאים', 37, 150, 'keter', GOLDL),
    T('Of', 'של צאצאינו היקרים', 44.5, 50, 'frank', CREAM),
    T('Groom', 'החתן מנחם מענדל נ״י', 51, 84, 'keter', CREAM),
    T('Bride', 'עב״ג הכלה שרה תחי׳', 58, 84, 'keter', CREAM),
    T('Date', 'שתתקיים אי״ה ביום חמישי פרשת חוקת-בלק\nי׳ תמוז תשפ״ז בשעה 8:00 בערב', 68, 50, 'frank', CREAM),
    T('Place', 'באולם ״בית שמחה״, רחוב רבי עקיבא 80, בני ברק', 75.5, 46, 'frank', GOLDL),
    T('Groom parents', 'הורי החתן\nיצחק ומרים פרידמן', 86, 44, 'frank', CREAM, { x: 70, w: 34 }),
    T('Bride parents', 'הורי הכלה\nדוד ושושנה גולד', 86, 44, 'frank', CREAM, { x: 30, w: 34 }),
  ]),

  tpl('sheva-brachos-he', 'שבע ברכות · פרחים', 'sheva-brachos', 'he', 'art:floral:blush', [
    T('Top', 'בס״ד', 7, 34, 'frank', '#5b3a35', { w: 14 }),
    T('Heading', 'שבע ברכות', 20, 170, 'suez', '#a0685a'),
    T('Honor', 'לכבוד החתן והכלה', 29.5, 56, 'frank', '#5b3a35'),
    T('Names', 'אליהו נ״י ומלכה תחי׳', 36, 96, 'keter', '#5b3a35'),
    O('flourish', 'blush', 43.5, 32),
    T('Invitation', 'הננו מתכבדים להזמינכם להשתתף\nבסעודת שבע ברכות', 52, 54, 'frank', '#5b3a35'),
    T('Date', 'שתתקיים אי״ה ביום חמישי, י׳ תמוז תשפ״ז\nבשעה 8:30 בערב', 62, 50, 'frank', '#5b3a35'),
    T('Place', 'בבית משפחת ברגר, רחוב חזון איש 15, בני ברק', 70.5, 48, 'frank', '#a0685a'),
    T('Hosts', 'המארחים: יהודה ודבורה ברגר', 80, 48, 'frank', '#5b3a35', { bold: true }),
  ]),

  tpl('vach-nacht-yi', 'וואך נאכט · שטערן', 'vach-nacht', 'yi', 'art:stars:midnight', [
    T('Top', 'ב״ה', 9.5, 36, 'frank', GOLDL, { w: 14 }),
    T('Opening', 'מיט שבח והודאה צום אייבערשטן', 19, 52, 'frank', CREAM),
    T('Invitation', 'לאדענען מיר אייך איין צו דער', 25, 52, 'frank', CREAM),
    T('Heading', 'וואך נאכט', 35, 190, 'stam', GOLDL),
    T('Of', 'פון אונזער נייגעבוירענעם זון נ״י', 45.5, 56, 'frank', CREAM),
    O('divider', 'midnight', 52, 30),
    T('Date', 'מאנטאג צו נאכטס, ערב ל״ג בעומר', 58.5, 54, 'frank', CREAM),
    T('Time', 'פון 8:30 ביז 11:00', 64, 52, 'frank', GOLDL, { bold: true }),
    T('Place', 'ביי אונז אין שטוב\n18 ראטלעדזש סטריט', 71.5, 50, 'frank', CREAM),
    T('Families', 'משפחת וויים\nמשפחת קליין', 84, 50, 'frank', GOLDL),
  ]),

  tpl('bris-he', 'ברית מילה · תכלת', 'bris', 'he', 'art:watercolor:sky', [
    T('Top', 'בס״ד', 8.5, 38, 'frank', '#23415e', { x: 84, w: 12 }),
    T('Opening', 'בשבח והודיה להשי״ת על הולדת בננו נ״י', 16, 52, 'frank', '#23415e'),
    T('Invitation', 'הננו מתכבדים להזמינכם להשתתף בשמחת', 22, 52, 'frank', '#23415e'),
    T('Heading', 'ברית המילה', 32, 180, 'keter', '#3f6f9c'),
    O('magen', 'sky', 42.5, 9),
    T('Date', 'שתתקיים אי״ה ביום שלישי, ל״ג בעומר\nי״ח אייר תשפ״ז', 51, 54, 'frank', '#23415e'),
    T('Time', 'תפילת שחרית: 7:00 · הברית: 8:00', 59, 50, 'frank', '#3f6f9c', { bold: true }),
    T('Place', 'בבית הכנסת ״אהל משה״\nרחוב השומר 4, ירושלים', 66.5, 50, 'frank', '#23415e'),
    T('Parents', 'ההורים\nשמעון ואסתר כץ', 80, 48, 'frank', '#23415e', { x: 70, w: 36 }),
    T('Grandparents', 'הסבים\nמשפחות כץ ושפירא', 80, 48, 'frank', '#23415e', { x: 30, w: 36 }),
  ]),

  tpl('shalom-zachor-he', 'שלום זכר · קלאסי', 'shalom-zachor', 'he', 'art:classic:ivory', [
    T('Top', 'בס״ד', 10.4, 34, 'frank', INK, { w: 20 }),
    T('Opening', 'בשבח והודיה להשי״ת', 17, 54, 'frank', GOLD),
    T('Heading', 'שלום זכר', 29, 200, 'stam', INK),
    T('Reason', 'לכבוד הולדת בננו נ״י', 40, 60, 'frank', INK),
    O('divider', 'ivory', 47, 34),
    T('Date', 'ליל שבת קודש פרשת בשלח\nשבת שירה, ט״ו בשבט תשפ״ז', 55, 54, 'frank', INK),
    T('Time', 'לאחר הסעודה', 63, 52, 'frank', GOLD, { bold: true }),
    T('Place', 'בביתנו, רחוב סוקולוב 22, בני ברק', 69.5, 50, 'frank', INK),
    T('Family', 'משפחת רוזנברג', 82, 72, 'keter', GOLD),
  ]),

  tpl('kiddush-yi', 'קידוש · ראזע', 'kiddush', 'yi', 'art:watercolor:rose', [
    T('Top', 'ב״ה', 8.5, 38, 'frank', '#6a3b4a', { x: 84, w: 12 }),
    T('Opening', 'מיט שבח והודאה צום אייבערשטן', 17, 52, 'frank', '#6a3b4a'),
    T('Heading', 'קידוש', 28, 220, 'stam', '#c06d88'),
    T('Reason', 'לכבוד דער געבורט פון אונזער טאכטער תחי׳', 39.5, 54, 'frank', '#6a3b4a'),
    O('flourish', 'rose', 46.5, 30),
    T('Date', 'שבת קודש פרשת בשלח', 54, 56, 'frank', '#6a3b4a'),
    T('Time', 'נאך דאווענען', 60, 54, 'frank', '#c06d88', { bold: true }),
    T('Place', 'אין בית מדרש ״אהבת תורה״\nבארא פארק', 67.5, 50, 'frank', '#6a3b4a'),
    T('Family', 'משפחת הערש', 81, 76, 'keter', '#c06d88'),
  ]),

  tpl('kiddush-en', 'Kiddush · Botanical', 'kiddush', 'en', 'art:floral:sage', [
    T('Opening', 'With gratitude to Hashem', 16, 50, 'cormorant', '#33402c', { italic: true }),
    T('Invitation', 'please join us for a', 21, 50, 'cormorant', '#33402c'),
    T('Heading', 'Kiddush', 31, 210, 'parisienne', '#5d7a4c'),
    T('Reason', 'in honor of the birth of our daughter', 41, 52, 'cormorant', '#33402c'),
    O('laurel', 'sage', 49, 26),
    T('Date', 'Shabbos Parshas Beshalach\nJanuary 23, 2027', 58, 54, 'cormorant', '#33402c', { bold: true }),
    T('Time', 'following davening', 65.5, 48, 'cormorant', '#5d7a4c', { upper: true, ls: 0.1 }),
    T('Place', 'Congregation Ohr Torah\n12 Maple Avenue, Lakewood', 72, 48, 'cormorant', '#33402c'),
    T('Family', 'The Levy Family', 84, 70, 'parisienne', '#5d7a4c'),
  ]),

  tpl('baby-boy-en', 'Baby Boy · Sky', 'baby-boy', 'en', 'art:watercolor:sky', [
    T('Heading', 'Mazel Tov!', 18, 160, 'vibes', '#3f6f9c'),
    T('Sub', 'IT’S A BOY', 28, 72, 'cinzel', '#23415e', { ls: 0.18 }),
    T('Announcement', 'With gratitude to Hashem, we are thrilled\nto announce the birth of our son', 37, 50, 'cormorant', '#23415e'),
    O('magen', 'sky', 47, 9),
    T('Born', 'Born on Tuesday, May 25, 2027\nLag BaOmer, 18 Iyar 5787', 56, 52, 'cormorant', '#23415e', { bold: true }),
    T('Details', '7 lbs 4 oz', 63.5, 48, 'cormorant', '#3f6f9c', { italic: true }),
    T('Parents', 'Moshe & Rivka Katz', 74, 90, 'vibes', '#3f6f9c'),
    T('Grandparents', 'Proud grandparents\nThe Katz and Shapiro families', 83.5, 44, 'cormorant', '#23415e'),
  ]),

  tpl('baby-girl-he', 'נולדה בת · ורוד', 'baby-girl', 'he', 'art:watercolor:rose', [
    T('Top', 'בס״ד', 8.5, 38, 'frank', '#6a3b4a', { x: 84, w: 12 }),
    T('Heading', 'מזל טוב!', 19, 170, 'suez', '#c06d88'),
    T('Sub', 'נולדה לנו בת', 29, 90, 'keter', '#6a3b4a'),
    T('Announcement', 'בשבח והודיה להשי״ת אנו שמחים לבשר\nעל הולדת בתנו היקרה תחי׳', 38.5, 52, 'frank', '#6a3b4a'),
    O('flourish', 'rose', 47, 30),
    T('Blessing', 'יהי רצון שנזכה לגדלה לתורה לחופה ולמעשים טובים', 54, 46, 'frank', '#c06d88'),
    T('Born', 'נולדה ביום שני, כ״ד טבת תשפ״ז', 61, 52, 'frank', '#6a3b4a', { bold: true }),
    T('Parents', 'ההורים המאושרים\nנחום ויהודית ליבוביץ', 74, 56, 'frank', '#6a3b4a'),
  ]),

  tpl('pidyon-haben-he', 'פדיון הבן · זהב', 'pidyon-haben', 'he', 'art:damask:emerald', [
    T('Top', 'בס״ד', 11, 36, 'frank', DARK, { w: 14 }),
    T('Opening', 'בשבח והודיה להשי״ת', 16.5, 52, 'frank', '#8a6a2e'),
    T('Invitation', 'הננו מתכבדים להזמינכם להשתתף בסעודת מצוה', 22, 48, 'frank', DARK, { w: 70 }),
    T('Heading', 'פדיון הבן', 32, 180, 'keter', '#8a6a2e'),
    T('Of', 'של בננו הבכור נ״י', 42, 58, 'frank', DARK),
    O('divider', 'ivory', 48.5, 30),
    T('Date', 'שתתקיים אי״ה ביום ראשון פרשת יתרו\nט״ז שבט תשפ״ז', 56, 52, 'frank', DARK, { w: 70 }),
    T('Time', 'הפדיון בשעה 7:30 בערב', 63.5, 50, 'frank', '#8a6a2e', { bold: true }),
    T('Place', 'באולם ״היכל שלמה״\nרחוב בן גוריון 9, ביתר עילית', 70.5, 48, 'frank', DARK, { w: 70 }),
    T('Parents', 'ההורים\nאפרים ושרה וייס', 82, 50, 'frank', DARK),
  ]),

  tpl('upsherin-he', 'חלאקה · ל״ג בעומר', 'upsherin', 'he', 'art:deco:charcoal', [
    T('Top', 'בס״ד', 9, 38, 'frank', GOLDL, { x: 84, w: 12 }),
    T('Opening', 'בשבח והודיה להשי״ת', 21, 52, 'frank', CREAM),
    T('Invitation', 'הננו מתכבדים להזמינכם להשתתף בשמחת', 26.5, 50, 'frank', CREAM),
    T('Heading', 'החלאקה', 36, 200, 'stam', GOLDL),
    T('Of', 'של בננו היקר', 45.5, 54, 'frank', CREAM),
    T('Name', 'שלמה זלמן נ״י', 52, 100, 'keter', GOLDL),
    T('Age', 'במלאות לו שלש שנים', 58.5, 50, 'frank', CREAM),
    T('Date', 'ביום שלישי, ל״ג בעומר, י״ח אייר תשפ״ז\nבשעה 11:00 בבוקר', 66.5, 50, 'frank', CREAM),
    T('Place', 'בביתנו, רחוב רשב״י 3, מירון', 74.5, 48, 'frank', GOLDL),
    T('Parents', 'ההורים\nזאב וחיה גרוס', 84, 48, 'frank', CREAM),
  ]),

  tpl('bar-mitzvah-he', 'בר מצוה · כתר', 'bar-mitzvah', 'he', 'art:crown:burgundy', [
    T('Top', 'בס״ד', 16, 36, 'frank', GOLDL, { x: 84, w: 12 }),
    T('Opening', 'בשבח והודיה להשי״ת', 24.5, 52, 'frank', CREAM),
    T('Invitation', 'הננו מתכבדים להזמינכם להשתתף בשמחת', 29.5, 50, 'frank', CREAM),
    T('Heading', 'בר המצוה', 38, 190, 'keter', GOLDL),
    T('Of', 'של בננו היקר', 47.5, 54, 'frank', CREAM),
    T('Name', 'שמואל נ״י', 54, 110, 'keter', CREAM),
    T('Date', 'שתתקיים אי״ה ביום ראשון פרשת יתרו\nט״ז שבט תשפ״ז, בשעה 7:30 בערב', 65, 50, 'frank', CREAM),
    T('Place', 'באולם ״כתר תורה״, רחוב עזרא 21, בני ברק', 73, 46, 'frank', GOLDL),
    T('Parents', 'ההורים\nאהרן ונחמה ברקוביץ', 84, 50, 'frank', CREAM),
  ]),

  tpl('bar-mitzvah-en', 'Bar Mitzvah · Art Deco', 'bar-mitzvah', 'en', 'art:deco:navy', [
    T('Opening', 'With gratitude to Hashem', 22, 50, 'cormorant', CREAM, { italic: true }),
    T('Invitation', 'we invite you to join us at the', 27, 48, 'cormorant', CREAM),
    T('Heading', 'BAR MITZVAH', 35, 130, 'cinzel', GOLDL, { ls: 0.06 }),
    T('Of', 'of our son', 43, 50, 'cormorant', CREAM, { italic: true }),
    T('Name', 'Shmuel', 51, 170, 'vibes', GOLDL),
    O('divider', 'navy', 59, 30),
    T('Date', 'Sunday, January 24, 2027\n16 Shevat 5787 · 7:30 pm', 66, 52, 'cormorant', CREAM, { bold: true }),
    T('Place', 'Ateres Chynka Hall\n1 Brooklyn Avenue, Brooklyn', 75, 46, 'cormorant', CREAM),
    T('Parents', 'Aaron & Nechama Berkowitz', 85, 52, 'cormorant', GOLDL, { upper: true, ls: 0.06 }),
  ]),

  tpl('bas-mitzvah-en', 'Bas Mitzvah · Blush', 'bas-mitzvah', 'en', 'art:floral:blush', [
    T('Opening', 'With gratitude to Hashem', 17, 50, 'cormorant', '#5b3a35', { italic: true }),
    T('Invitation', 'please join us to celebrate the', 22, 50, 'cormorant', '#5b3a35'),
    T('Heading', 'Bas Mitzvah', 32, 170, 'vibes', '#a0685a'),
    T('Of', 'of our daughter', 41, 50, 'cormorant', '#5b3a35', { italic: true }),
    T('Name', 'CHAYA MUSHKA', 48, 92, 'cinzel', '#5b3a35', { ls: 0.08 }),
    O('flourish', 'blush', 55, 30),
    T('Date', 'Wednesday, April 14, 2027\n7:00 pm', 63, 52, 'cormorant', '#5b3a35', { bold: true }),
    T('Place', 'The Garden Hall\n42 Ocean Parkway, Brooklyn', 72, 48, 'cormorant', '#5b3a35'),
    T('Parents', 'Mendel & Devorah Schwartz', 83, 54, 'cormorant', '#a0685a', { italic: true }),
  ]),

  tpl('siyum-he', 'סיום מסכת · ספר', 'siyum', 'he', 'art:arch:navy', [
    T('Top', 'בס״ד', 15, 36, 'frank', DARK),
    T('Opening', 'בשמחה ובהודאה להשי״ת', 23, 52, 'frank', '#8a6a2e'),
    T('Invitation', 'הננו מזמינים אתכם להשתתף בשמחת', 28, 50, 'frank', DARK),
    T('Heading', 'סיום מסכת', 36, 160, 'keter', '#8a6a2e'),
    T('Masechta', 'ברכות', 45, 120, 'stam', DARK),
    O('divider', 'ivory', 53, 28),
    T('By', 'שנלמדה ע״י חברי השיעור היומי', 59, 48, 'frank', DARK, { w: 64 }),
    T('Date', 'ביום חמישי, י׳ תמוז תשפ״ז\nבשעה 9:00 בערב', 66, 50, 'frank', DARK, { w: 64 }),
    T('Place', 'בבית המדרש ״אור החיים״', 74, 48, 'frank', '#8a6a2e'),
    T('Meal', 'הסיום ייערך בסעודת מצוה', 80, 46, 'frank', DARK),
  ]),

  tpl('sefer-torah-he', 'הכנסת ספר תורה · כתר', 'sefer-torah', 'he', 'art:crown:emerald', [
    T('Top', 'בס״ד', 16, 36, 'frank', GOLDL, { x: 84, w: 12 }),
    T('Opening', 'בשמחה רבה הננו מתכבדים להזמינכם להשתתף בשמחת', 24.5, 48, 'frank', CREAM),
    T('Heading', 'הכנסת ספר תורה', 33, 140, 'keter', GOLDL),
    T('Dedication', 'לעילוי נשמת\nר׳ יוסף בן ר׳ אברהם ז״ל', 42.5, 54, 'frank', CREAM),
    O('divider', 'emerald', 50, 30),
    T('Writing', 'כתיבת האותיות האחרונות: 3:00 אחה״צ\nבבית משפחת שטרן, רחוב הרב קוק 7', 57.5, 46, 'frank', CREAM),
    T('Procession', 'התהלוכה תצא בשעה 4:30\nלבית הכנסת ״היכל יוסף״', 66, 48, 'frank', GOLDL),
    T('Date', 'ביום ראשון פרשת וארא, כ״ד טבת תשפ״ז', 74, 48, 'frank', CREAM),
    T('Hosts', 'משפחת שטרן', 85, 76, 'keter', GOLDL),
  ]),

  tpl('chanukas-habayis-he', 'חנוכת הבית · מינימלי', 'chanukas-habayis', 'he', 'art:minimal:white', [
    T('Top', 'בס״ד', 6, 36, 'frank', '#1d1d1d', { x: 86, w: 12 }),
    T('Opening', 'בשבח והודיה להשי״ת שזיכנו לבנות את ביתנו', 17, 48, 'frank', '#1d1d1d'),
    T('Heading', 'חנוכת הבית', 28, 170, 'suez', '#1d1d1d'),
    T('Verse', '״מזמור שיר חנוכת הבית לדוד״', 37.5, 54, 'frank', '#6b6b6b', { italic: true }),
    T('Invitation', 'נשמח לראותכם בשמחתנו', 46, 56, 'frank', '#1d1d1d'),
    T('Date', 'ביום ראשון, ט״ז שבט תשפ״ז\nבין השעות 7:00–10:00 בערב', 56, 52, 'frank', '#1d1d1d'),
    T('Place', 'בביתנו החדש, רחוב הנביאים 31, ירושלים', 66, 50, 'frank', '#1d1d1d', { bold: true }),
    T('Family', 'משפחת אדלר', 80, 84, 'keter', '#1d1d1d'),
  ]),

  tpl('seudas-hodaah-he', 'סעודת הודאה · זהב', 'seudas-hodaah', 'he', 'art:classic:ivory', [
    T('Top', 'בס״ד', 10.4, 34, 'frank', INK, { w: 20 }),
    T('Verse', '״הודו לה׳ כי טוב כי לעולם חסדו״', 16, 56, 'frank', GOLD),
    T('Heading', 'סעודת הודאה', 27, 160, 'keter', INK),
    T('Reason', 'בשבח והודיה להשי״ת על החסד הגדול שעשה עמנו', 36.5, 50, 'frank', INK),
    O('divider', 'ivory', 43, 34),
    T('Invitation', 'הננו מתכבדים להזמינכם להשתתף בשמחתנו', 50, 52, 'frank', INK),
    T('Date', 'ביום רביעי, ז׳ ניסן תשפ״ז\nבשעה 8:00 בערב', 58.5, 52, 'frank', INK),
    T('Place', 'באולם ״אחוזת ברכה״, רחוב הרב שך 40, בני ברק', 67, 48, 'frank', GOLD),
    T('Family', 'משפחת פרלמן', 82, 76, 'keter', GOLD),
  ]),

  tpl('melave-malka-en', 'Melave Malka · Starry Night', 'melave-malka', 'en', 'art:stars:midnight', [
    T('Invitation', 'You are cordially invited to a', 17, 50, 'cormorant', CREAM, { italic: true }),
    T('Heading', 'Melave Malka', 27, 160, 'vibes', GOLDL),
    T('Sub', 'AN EVENING OF MUSIC & INSPIRATION', 36.5, 44, 'cinzel', CREAM, { ls: 0.08 }),
    O('divider', 'midnight', 43, 30),
    T('Speaker', 'Guest speaker\nRabbi Yisroel Klein', 51, 56, 'cormorant', CREAM),
    T('Date', 'Motzei Shabbos Parshas Beshalach\nJanuary 23, 2027 · 8:30 pm', 62, 52, 'cormorant', GOLDL, { bold: true }),
    T('Place', 'Bais Medrash Ohr Chaim\n300 Rutledge Street, Brooklyn', 72, 48, 'cormorant', CREAM),
    T('Note', 'Live music · Hot food · Raffle', 82, 46, 'cormorant', GOLDL, { upper: true, ls: 0.08 }),
  ]),

  tpl('anniversary-en', 'Anniversary · Gold Deco', 'anniversary', 'en', 'art:deco:charcoal', [
    T('Opening', 'With gratitude to Hashem', 18, 48, 'cormorant', CREAM, { italic: true }),
    T('Heading', 'Twenty-Five', 28, 150, 'vibes', GOLDL),
    T('Sub', 'YEARS TOGETHER', 37, 58, 'cinzel', CREAM, { ls: 0.22 }),
    O('divider', 'charcoal', 44, 30),
    T('Invitation', 'please join us in celebrating\nthe 25th anniversary of', 51.5, 50, 'cormorant', CREAM),
    T('Names', 'Dovid & Esther Rosen', 60.5, 96, 'vibes', GOLDL),
    T('Date', 'Sunday, March 7, 2027 · 7:00 pm', 69.5, 50, 'cormorant', CREAM, { bold: true }),
    T('Place', 'The Rosen home · 22 Maple Avenue, Lakewood', 75.5, 44, 'cormorant', CREAM),
    T('Hosts', 'With love from your children and grandchildren', 84, 44, 'cormorant', GOLDL, { italic: true }),
  ]),

  tpl('bavarfen-yi', 'באווארפן · דאמאסק', 'bavarfen', 'yi', 'art:damask:navy', [
    T('Top', 'ב״ה', 11, 36, 'frank', DARK, { w: 14 }),
    T('Opening', 'מיט שבח והודאה צום אייבערשטן', 17, 50, 'frank', '#8a6a2e'),
    T('Invitation', 'לאדענען מיר אייך הערצליך איין צום', 22.5, 48, 'frank', DARK, { w: 70 }),
    T('Heading', 'באווארפן', 32, 170, 'keter', '#8a6a2e'),
    T('Of', 'פון אונזער זון דעם חתן', 41.5, 54, 'frank', DARK),
    T('Name', 'שמואל נ״י', 48, 96, 'keter', DARK),
    O('divider', 'ivory', 54.5, 30),
    T('Date', 'שבת קודש פרשת תרומה\nאין שול נאך קריאת התורה', 61.5, 50, 'frank', DARK, { w: 70 }),
    T('Kiddush', 'א קידוש וועט פארקומען נאכ׳ן דאווענען', 69.5, 48, 'frank', '#8a6a2e', { bold: true, w: 70 }),
    T('Place', 'אין בית מדרש ״אהבת ישראל״, 15 הייוואד עוו.', 75.5, 46, 'frank', DARK, { w: 70 }),
    T('Parents', 'די עלטערן\nמשה און פיגא גרינפעלד', 84, 48, 'frank', DARK),
  ]),

  tpl('birthday-en', 'Birthday · Garden', 'birthday', 'en', 'art:floral:sage', [
    T('Invitation', 'join us to celebrate', 17, 50, 'cormorant', '#33402c', { italic: true }),
    T('Name', 'Malky’s', 26, 150, 'pinyon', '#5f7a50'),
    T('Heading', '12TH BIRTHDAY', 36, 76, 'cinzel', '#33402c', { ls: 0.14 }),
    O('flourish', 'sage', 44, 30),
    T('Date', 'Sunday, June 6, 2027\n3:00 – 6:00 pm', 53, 54, 'cormorant', '#33402c', { bold: true }),
    T('Place', 'Prospect Park Picnic House\nBrooklyn, NY', 63, 50, 'cormorant', '#33402c'),
    T('Note', 'Crafts · Games · Ice cream', 73, 46, 'cormorant', '#5f7a50', { upper: true, ls: 0.1 }),
    T('RSVP', 'Please let us know by May 30 · Chaya 718-555-0123', 82, 42, 'cormorant', '#33402c'),
  ]),

  tpl('siyum-en', 'Siyum · Modern', 'siyum', 'en', 'art:minimal:white', [
    T('Opening', 'WITH GRATITUDE TO HASHEM', 12, 40, 'inter', '#6b6b6b', { ls: 0.24 }),
    T('Heading', 'Siyum', 24, 210, 'bodoni', '#1d1d1d'),
    T('Mesechta', 'Mesechta Bava Metzia', 35, 70, 'bodoni', '#1d1d1d', { italic: true }),
    T('Invitation', 'You are invited to join our son\nas he completes the mesechta', 45, 50, 'garamond', '#1d1d1d'),
    T('Name', 'Yehuda Leib Stern', 55, 80, 'garamond', '#1d1d1d', { bold: true }),
    T('Date', 'Thursday evening, February 18, 2027 · 8:00 pm', 65, 44, 'inter', '#1d1d1d', { ls: 0.04 }),
    T('Place', 'Bais Medrash Zichron Moshe · 410 Avenue L, Brooklyn', 70.5, 40, 'inter', '#6b6b6b', { ls: 0.04 }),
    T('Parents', 'Avrohom & Shaindy Stern', 82, 56, 'garamond', '#1d1d1d', { italic: true }),
  ]),
]

/** Every built-in design: the photo designs first, then the template pack, then the drawn ones. */
export const STARTER_TEMPLATES: Template[] = [...PHOTO_TEMPLATES, ...PACK_TEMPLATES, ...DRAWN_TEMPLATES]
