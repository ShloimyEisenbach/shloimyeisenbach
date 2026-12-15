export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80)

export const stripHtml = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

export const readingTime = (html: string) => Math.max(1, Math.round(stripHtml(html).split(' ').filter(Boolean).length / 220))

export const formatDate = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' }) =>
  iso ? new Date(iso).toLocaleDateString('en-US', opts) : ''

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const randInt = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0] % max

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Only allow normal link types (web, email, phone, WhatsApp, same-site). Anything else, like javascript:, becomes '#'. */
export function safeHref(u: string | null | undefined): string {
  const s = String(u ?? '').trim()
  if (/^\/(?!\/|\\)/.test(s)) return s
  if (/^(https?:|mailto:|tel:|sms:|whatsapp:)/i.test(s)) return s
  return '#'
}
