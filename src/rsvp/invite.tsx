import '@/simcha/fontFiles'
import { supabaseConfig } from '@/lib/supabase'
import { hebrewDate } from '@/tools/hebrew'
import { Art, Words } from '@/tools/print/sheet'
import { themeFor, type ThemeId } from '@/tools/print/art'

export type RsvpLang = 'en' | 'he' | 'yi'
export type Status = 'yes' | 'maybe' | 'no'
export interface Invite {
  theme: ThemeId; lang: RsvpLang; occasion: string
  lineHe: string; he: string; lineEn: string; en: string
  date: string; afterSunset: boolean; time: string; place: string; address: string
  /** Ask for men, women and children apart, for separate seating. */
  split: boolean; phone: boolean; until: string
  /** A shared Simcha Studio design to show in place of the drawn card. */
  design: string
}
export interface RsvpEvent { id: string; title: string; details: Invite & { link?: string }; closed: boolean }
export interface Reply { id: string; name: string; status: Status; men: number; women: number; children: number; phone: string; note: string; by_host: boolean; created_at: string }

export const OCCASIONS: Record<string, [string, string, string]> = {
  wedding: ['Wedding', 'הנכם מוזמנים לחתונת', 'You are invited to the wedding of'],
  vort: ['Vort', 'הנכם מוזמנים לאירוסי', 'You are invited to the vort of'],
  sheva: ['Sheva Brachos', 'הנכם מוזמנים לשבע ברכות של', 'You are invited to the sheva brachos of'],
  bar: ['Bar Mitzvah', 'הנכם מוזמנים לבר מצוה של', 'You are invited to the bar mitzvah of'],
  bris: ['Bris', 'הנכם מוזמנים לברית של', 'You are invited to the bris of'],
  kiddush: ['Kiddush', 'הנכם מוזמנים לקידוש לכבוד', 'You are invited to a kiddush in honor of'],
  other: ['Another simcha', 'הנכם מוזמנים לשמחת', 'You are invited to celebrate with'],
}
/** The design that goes with each occasion. */
export const OCCASION_DESIGN: Record<string, ThemeId> = { wedding: 'wedding-roses', vort: 'vort', sheva: 'sheva-brachos', bar: 'bar-mitzvah', bris: 'bris', kiddush: 'shabbos', other: 'wedding-marble' }
/** A Sunday some weeks away, so the example is never on Shabbos. */
const soon = () => { const d = new Date(); d.setDate(d.getDate() + 49 - d.getDay()); return d.toISOString().slice(0, 10) }
export const INVITE: Invite = {
  theme: 'wedding-roses', lang: 'en', occasion: 'wedding', lineHe: OCCASIONS.wedding[1], he: 'דוד ושרה', lineEn: OCCASIONS.wedding[2], en: 'David & Sarah',
  date: soon(), afterSunset: false, time: '19:00', place: '', address: '', split: true, phone: false, until: '', design: '',
}
export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)
const str = (v: unknown, d: string, max = 160) => (typeof v === 'string' ? v.slice(0, max) : d)
/** What is saved can be older than this version, or changed by hand: every part is checked before it is shown. */
export function readInvite(d: unknown): Invite & { link?: string } {
  const x = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>, day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : '')
  return {
    theme: themeFor(String(x.theme), 'invitation').id, lang: x.lang === 'he' || x.lang === 'yi' ? x.lang : 'en', occasion: str(x.occasion, 'other', 20),
    lineHe: str(x.lineHe, ''), he: str(x.he, ''), lineEn: str(x.lineEn, ''), en: str(x.en, ''),
    date: day(x.date), afterSunset: !!x.afterSunset, time: /^\d{2}:\d{2}$/.test(String(x.time)) ? String(x.time) : '', place: str(x.place, ''), address: str(x.address, '', 240),
    split: x.split !== false, phone: !!x.phone, until: day(x.until), design: isUuid(String(x.design)) ? String(x.design) : '',
    ...(typeof x.link === 'string' && /^https:\/\/[^\s"<>]+$/.test(x.link) ? { link: x.link } : {}),
  }
}
export const titleOf = (i: Invite) => (i.en || i.he).replace(/\s+/g, ' ').trim().slice(0, 120)

export const STRINGS = {
  en: { yes: 'We’re coming', maybe: 'Maybe', no: 'Can’t make it', many: 'How many are coming?', men: 'Men', women: 'Women', children: 'Children', people: 'People', name: 'Your name', phone: 'Phone (optional)', note: 'A wish for the family (optional)', send: 'Send reply', sending: 'Sending…', change: 'Change my reply', other: 'Reply for someone else', tyes: 'See you at the simcha!', tno: 'Thank you for letting us know.', tmaybe: 'Thank you! Tell us when you know.', cal: 'Add to calendar', map: 'Directions', closed: 'Replies are closed.', until: 'Please reply by', only: 'Only the hosts see your reply.', open: 'Tap to open', q: 'Will you join us?', less: 'One fewer', more: 'One more' },
  he: { yes: 'מגיעים', maybe: 'אולי', no: 'לא נוכל להגיע', many: 'כמה תהיו?', men: 'גברים', women: 'נשים', children: 'ילדים', people: 'אנשים', name: 'השם שלכם', phone: 'טלפון (לא חובה)', note: 'ברכה למשפחה (לא חובה)', send: 'שליחת התשובה', sending: 'שולח…', change: 'שינוי התשובה', other: 'תשובה עבור מישהו אחר', tyes: 'נתראה בשמחה!', tno: 'תודה שעדכנתם.', tmaybe: 'תודה! עדכנו אותנו כשתדעו.', cal: 'הוספה ליומן', map: 'ניווט', closed: 'כבר אי אפשר להשיב.', until: 'נא להשיב עד', only: 'רק בעלי השמחה רואים את התשובה.', open: 'הקישו לפתיחה', q: 'האם תשמחו איתנו?', less: 'אחד פחות', more: 'עוד אחד' },
  yi: { yes: 'מיר קומען', maybe: 'אפשר', no: 'קענען נישט קומען', many: 'וויפיל מענטשן?', men: 'מענער', women: 'פרויען', children: 'קינדער', people: 'מענטשן', name: 'אייער נאמען', phone: 'טעלעפאן (אויב איר ווילט)', note: 'א ברכה פאר די משפחה (אויב איר ווילט)', send: 'שיקט די ענטפער', sending: 'עס גייט…', change: 'טוישן די ענטפער', other: 'ענטפערן פאר נאך איינעם', tyes: 'מען וועט זיך זען ביי די שמחה!', tno: 'א דאנק פאר׳ן לאזן וויסן.', tmaybe: 'א דאנק! לאזט אונז וויסן ווען איר ווייסט.', cal: 'לייגן אין קאלענדאר', map: 'ווי אזוי צו פארן', closed: 'מען קען שוין נישט ענטפערן.', until: 'ביטע ענטפערט ביז', only: 'נאר די בעלי שמחה זעען אייער ענטפער.', open: 'דריקט צו עפענען', q: 'וועט איר קומען?', less: 'איינס ווייניגער', more: 'נאך איינס' },
} satisfies Record<RsvpLang, Record<string, string>>

const at = (i: Pick<Invite, 'date' | 'time'>) => new Date(`${i.date}T${i.time || '12:00'}`)
const HE_DAYS = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת קודש']
export function whenOf(i: Invite) {
  if (!i.date) return { he: '', en: '', time: '' }
  const d = at(i)
  return { he: `${HE_DAYS[d.getDay()]}, ${hebrewDate(i.date, i.afterSunset).he}`, en: d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), time: i.time ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '' }
}

export const CARD_W = 480, CARD_H = 672
const size = (s: string, w: number, max: number, k = .5) => Math.min(max, w / (Math.max(...s.split('\n').map((x) => x.length), 1) * k))

/** The invitation itself, always drawn at 480 × 672 and scaled to fit. */
export function InviteCard({ i }: { i: Invite }) {
  const th = themeFor(i.theme, 'invitation'), w = whenOf(i), at = th.areas.invitation!, inner = at[2] * CARD_W
  return (
    <div style={{ position: 'relative', width: CARD_W, height: CARD_H, overflow: 'hidden', color: th.ink }}>
      <Art id={th.id} piece="invitation" w={CARD_W} h={CARD_H} />
      <Words at={at} w={CARD_W} h={CARD_H}>
        {i.lineHe && i.he && <div dir="rtl" style={{ fontFamily: th.he, fontSize: 18, lineHeight: 1.3, color: th.gold }}>{i.lineHe}</div>}
        {i.he && <div dir="rtl" style={{ fontFamily: th.he, fontWeight: 500, fontSize: size(i.he, inner, 62), lineHeight: 1.12, whiteSpace: 'pre-line', marginTop: 4 }}>{i.he}</div>}
        {i.he && i.en && <div style={{ width: 46, height: 1.5, background: th.gold, margin: '14px 0 12px' }} />}
        {i.lineEn && i.en && <div style={{ fontFamily: th.en, fontWeight: 500, fontSize: 18, lineHeight: 1.25, color: th.gold }}>{i.lineEn}</div>}
        {i.en && <div style={{ fontFamily: th.en, fontWeight: 500, fontSize: size(i.en, inner, i.he ? 48 : 62), lineHeight: 1.1, whiteSpace: 'pre-line', marginTop: 4 }}>{i.en}</div>}
        {i.date && <div style={{ marginTop: 16, lineHeight: 1.42, fontWeight: 500 }}>
          <div dir="rtl" style={{ fontFamily: th.he, fontSize: 18 }}>{w.he}</div>
          <div style={{ fontFamily: th.en, fontSize: 18 }}>{w.en}{w.time && ` · ${w.time}`}</div>
        </div>}
        {(i.place || i.address) && <div style={{ marginTop: 10, lineHeight: 1.35, fontWeight: 500 }}>
          {i.place && <div dir="auto" style={{ fontFamily: /[֐-׿]/.test(i.place) ? th.he : th.en, fontSize: 19, color: th.gold }}>{i.place}</div>}
          {i.address && <div dir="auto" style={{ fontFamily: /[֐-׿]/.test(i.address) ? th.he : th.en, fontSize: 16 }}>{i.address}</div>}
        </div>}
      </Words>
    </div>
  )
}

/** Opens an event by its id. Anyone with the link can see the invitation, and nothing about who replied. */
export async function loadEvent(id: string): Promise<RsvpEvent | null | 'offline'> {
  if (!isUuid(id)) return null
  const c = await supabaseConfig()
  if (!c) return 'offline'
  try {
    const r = await fetch(`${c.url}/rest/v1/rpc/get_rsvp_event`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: c.key, ...(c.key.startsWith('eyJ') ? { authorization: `Bearer ${c.key}` } : {}) }, body: JSON.stringify({ p_id: id }) })
    if (!r.ok) return 'offline'
    const e = ((await r.json()) as RsvpEvent[])[0]
    return e ? { id: e.id, title: String(e.title), closed: !!e.closed, details: readInvite(e.details) } : null
  } catch { return 'offline' }
}

/** A calendar file at the hall's own clock time, five hours long. */
export function calendarFile(i: Invite, title: string, url: string): string {
  const p = (n: number) => String(n).padStart(2, '0'), day = (d: Date) => `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`, stamp = (d: Date) => `${day(d)}T${p(d.getHours())}${p(d.getMinutes())}00`
  const s = at(i), next = new Date(s); next.setDate(next.getDate() + 1)
  const esc = (x: string) => x.replace(/[\\;,]/g, (m) => '\\' + m).replace(/\r?\n/g, '\\n')
  const fold = (l: string) => l.match(/.{1,60}/gu)!.join('\r\n ')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//shloimyeisenbach.com//RSVP//EN', 'BEGIN:VEVENT', `UID:${url.split('/').pop()}@shloimyeisenbach.com`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    ...(i.time ? [`DTSTART:${stamp(s)}`, `DTEND:${stamp(new Date(s.getTime() + 5 * 3600_000))}`] : [`DTSTART;VALUE=DATE:${day(s)}`, `DTEND;VALUE=DATE:${day(next)}`]),
    `SUMMARY:${esc(title)}`, ...(i.place || i.address ? [`LOCATION:${esc([i.place, i.address].filter(Boolean).join(', '))}`] : []), `URL:${url}`, 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}
export const mapLink = (i: Invite) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([i.place, i.address].filter(Boolean).join(', '))}`
/** The last day to reply counts until midnight on the guest's own clock. */
export const pastDeadline = (until: string, now = new Date()) => !!until && now.getTime() > new Date(`${until}T23:59:59`).getTime()

export interface Totals { people: number; men: number; women: number; children: number; yes: number; maybe: number; no: number }
export function totalsOf(list: Pick<Reply, 'status' | 'men' | 'women' | 'children'>[]): Totals {
  const t: Totals = { people: 0, men: 0, women: 0, children: 0, yes: 0, maybe: 0, no: 0 }
  for (const r of list) { t[r.status]++; if (r.status === 'yes') { t.men += r.men; t.women += r.women; t.children += r.children; t.people += r.men + r.women + r.children } }
  return t
}
/** A spreadsheet of the replies. Cells that a spreadsheet would run as a formula are made plain text. */
export function csvOf(list: Reply[], split: boolean): string {
  const cell = (v: string | number) => { let s = String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const word = { yes: 'Coming', maybe: 'Maybe', no: 'Not coming' }
  const rows = list.map((r) => [r.name, word[r.status], ...(split ? [r.men, r.women, r.children] : []), r.men + r.women + r.children, r.phone, r.note, r.created_at.slice(0, 10)])
  return '\ufeff' + [['Name', 'Reply', ...(split ? ['Men', 'Women', 'Children'] : []), 'People', 'Phone', 'Note', 'Date'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}
