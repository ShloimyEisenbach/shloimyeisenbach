import { ETSY_API, etsyDb, EtsyError, getEtsyAccess, readConnection, type EtsyAccess } from './_etsy'
import { plainTitle } from './_etsy-listings'
import { options, personalization, type Answer, type Variation } from './_etsy-personalization'
import { esc, sha256, type Env } from './_lib'

/**
 * Emails personalized orders to the printing company (tables in migration 0023). Off until the owner switches
 * it on, and every email is sent by the owner, who adds the shipping label. The buyer's text is read from Etsy each time
 * an email is shown or sent, and the label is passed straight on: neither is stored or logged. The buyer's name, address
 * and messages are never read out of Etsy's answer. An order is claimed in the database before its email is sent.
 */
export const PRINTER_FROM = 'orders@shloimyeisenbach.com'

export interface PrinterSettings { enabled: boolean; enabled_at: string | null; printer_email: string; reply_to: string; note: string }
export interface PrinterItem { title: string; quantity: number; sku: string; options: Answer[]; personalization: Answer[]; image: string | null; url: string | null }
export interface PrinterMail { to: string; from: string; replyTo: string; subject: string; text: string; html: string; items: PrinterItem[]; note: string; /** Changes when anything in the email changes, so what is sent is what the owner saw. */ digest: string }

interface Receipt { receipt_id: number; status?: string; is_paid?: boolean; transactions?: { listing_id?: number | null; title?: string; sku?: string | null; quantity?: number; variations?: Variation[] }[] }

/** `message` can be shown as it is. `kind` says what to do with the order. */
export class PrinterError extends Error { constructor(public kind: 'failed' | 'skipped' | 'unclear', message: string) { super(message) } }

export const readPrinterSettings = async (env: Env) => (await etsyDb<PrinterSettings>(env, 'etsy_printer_settings?select=enabled,enabled_at,printer_email,reply_to,note'))[0] ?? null

const https = (u?: string | null) => (u?.startsWith('https://') ? u : null)
const lines = (s: string) => esc(s).replace(/\r?\n/g, '<br>')

export async function composeMail(o: { id: number | string; shop: string; items: PrinterItem[]; settings: Pick<PrinterSettings, 'printer_email' | 'reply_to' | 'note'>; test?: boolean }): Promise<PrinterMail> {
  const { items, settings: s } = o, n = items.reduce((sum, i) => sum + i.quantity, 0)
  const subject = `${o.test ? 'Test: ' : ''}Order ${o.id}: ${n} personalized ${n === 1 ? 'item' : 'items'} to print`
  const intro = o.test ? 'This is a test with a made-up order. Please don’t print it.' : `New personalized order from ${o.shop}.`
  const text = [intro, `Order number: ${o.id}`, ...items.map((i, k) => [
    `ITEM ${k + 1} of ${items.length}`, i.title, `Quantity: ${i.quantity}`, ...(i.sku ? [`SKU: ${i.sku}`] : []), ...i.options.map((a) => `${a.name}: ${a.value}`),
    '', 'TO PRINT, exactly as the buyer typed it:', ...i.personalization.map((a) => `${a.name}: ${a.value}`), ...(i.url ? ['', `Listing: ${i.url}`] : []),
  ].join('\n')), ...(s.note ? [s.note] : [])].join('\n\n')
  const html = `<div style="font:16px/1.5 Arial,sans-serif;color:#111;max-width:600px"><p>${esc(intro)}</p><p>Order number: <b>${esc(String(o.id))}</b></p>${items.map((i) => `
<div style="border:1px solid #ccc;border-radius:8px;padding:16px;margin:16px 0">${i.image ? `<img src="${esc(i.image)}" alt="" width="170" style="display:block;margin-bottom:12px">` : ''}
<p style="margin:0"><b>${i.url ? `<a href="${esc(i.url)}">${esc(i.title)}</a>` : esc(i.title)}</b></p>
<p style="margin:4px 0 12px">Quantity: <b>${i.quantity}</b>${i.sku ? `<br>SKU: ${esc(i.sku)}` : ''}${i.options.map((a) => `<br>${esc(a.name)}: ${esc(a.value)}`).join('')}</p>
<p style="margin:0;color:#555">To print, exactly as the buyer typed it:</p>${i.personalization.map((a) => `
<p style="margin:4px 0;padding:12px;background:#f3f3f3" dir="auto"><small>${esc(a.name)}</small><br><b>${lines(a.value)}</b></p>`).join('')}</div>`).join('')}${s.note ? `<p>${lines(s.note)}</p>` : ''}</div>`
  return { to: s.printer_email, from: PRINTER_FROM, replyTo: s.reply_to, subject, text, html, items, note: s.note, digest: await sha256(JSON.stringify([s.printer_email, s.reply_to, subject, text])) }
}

const SAMPLE: PrinterItem = { title: 'Personalized wooden sign (example)', quantity: 1, sku: 'EXAMPLE-1', options: [{ name: 'Size', value: '12 × 8 inches' }], personalization: [{ name: 'Personalization', value: 'The Cohen Family\nEst. 2019' }], image: null, url: null }
export const sampleMail = (settings: PrinterSettings) => composeMail({ id: '1234567890', shop: 'your shop', items: [SAMPLE], settings, test: true })

/** Reads one order from Etsy and writes its email. */
export async function orderMail(env: Env, access: EtsyAccess, id: number, settings: PrinterSettings, shop: string): Promise<PrinterMail> {
  const r = await fetch(`${ETSY_API}/shops/${access.shopId}/receipts/${id}`, { headers: { 'x-api-key': access.apiKey, authorization: `Bearer ${access.accessToken}` }, signal: AbortSignal.timeout(12_000) }).catch(() => null)
  if (r?.status === 404) throw new PrinterError('failed', 'Etsy no longer has this order.')
  const order = r?.ok ? ((await r.json().catch(() => null)) as Receipt | null) : null
  if (!order) throw new PrinterError('failed', r && [401, 403].includes(r.status) ? 'Etsy refused access. Reconnect Etsy in Site settings.' : 'Couldn’t read this order from Etsy.')
  const status = (order.status || '').toLowerCase()
  if (status === 'canceled' || status === 'fully refunded') throw new PrinterError('skipped', 'This order was canceled or refunded.')
  if (!order.is_paid) throw new PrinterError('skipped', 'This order isn’t paid.')
  const mine = (order.transactions || []).filter((t) => personalization(t.variations).length)
  if (!mine.length) throw new PrinterError('skipped', 'This order has no personalization.')
  const ids = [...new Set(mine.map((t) => t.listing_id).filter(Boolean))]
  // The email is still useful without its photos
  const photos = ids.length ? await etsyDb<{ listing_id: number; image_url: string | null }>(env, `etsy_listings?listing_id=in.(${ids.join(',')})&select=listing_id,image_url`).catch(() => []) : []
  return composeMail({
    id, shop, settings, items: mine.map((t) => ({
      title: plainTitle(t.title || ''), quantity: t.quantity ?? 1, sku: t.sku || '', options: options(t.variations), personalization: personalization(t.variations),
      image: https(photos.find((p) => Number(p.listing_id) === t.listing_id)?.image_url), url: t.listing_id ? `https://www.etsy.com/listing/${t.listing_id}` : null,
    })),
  })
}

/** Error codes from https://developers.cloudflare.com/email-service/api/send-emails/workers-api/ */
function sendProblem(e: unknown): PrinterError {
  const code = String((e as { code?: unknown } | null)?.code ?? ''), message = e instanceof Error ? e.message : ''
  if (code === 'E_RECIPIENT_NOT_ALLOWED' || code === 'E_RECIPIENT_PLAN_RESTRICTED' || /not (a )?verified/i.test(message) && !code.startsWith('E_SENDER')) return new PrinterError('failed', 'This address isn’t confirmed in Cloudflare yet. Its owner has to press the link in Cloudflare’s confirmation email.')
  if (code.startsWith('E_SENDER')) return new PrinterError('failed', 'Email sending isn’t set up for shloimyeisenbach.com in Cloudflare yet.')
  if (code === 'E_RECIPIENT_SUPPRESSED') return new PrinterError('failed', 'Cloudflare stopped sending to this address because earlier emails bounced or were marked as spam.')
  if (['E_RATE_LIMIT_EXCEEDED', 'E_DAILY_LIMIT_EXCEEDED', 'E_EMAIL_SENDING_NOT_READY'].includes(code)) return new PrinterError('failed', 'Cloudflare isn’t accepting more emails right now. Try again later.')
  if (e instanceof TypeError || (code.startsWith('E_') && code !== 'E_INTERNAL_SERVER_ERROR' && code !== 'E_DELIVERY_FAILED')) return new PrinterError('failed', `Cloudflare refused the email${code && ` (${code})`}.`)
  return new PrinterError('unclear', 'It isn’t certain whether this email went out. Check with the printing company before sending it again.')
}

const KINDS = [['pdf', 'application/pdf', '%PDF-'], ['png', 'image/png', '\x89PNG'], ['jpg', 'image/jpeg', '\xff\xd8\xff']] as const
export const MAX_LABELS = 5, MAX_LABEL_BYTES = 5 * 1024 * 1024

/** Checks the shipping labels by their contents, and gives them plain names: a file's own name can hold the buyer's. */
export async function readLabels(files: File[], order: string): Promise<EmailAttachment[]> {
  if (files.length > MAX_LABELS) throw new PrinterError('failed', `Add at most ${MAX_LABELS} files.`)
  if (files.reduce((n, f) => n + f.size, 0) > MAX_LABEL_BYTES) throw new PrinterError('failed', 'The label files are too big. Together they can be up to 5 MB.')
  return Promise.all(files.map(async (f, i) => {
    const content = await f.arrayBuffer(), start = String.fromCharCode(...new Uint8Array(content.slice(0, 5)))
    const kind = KINDS.find(([, , magic]) => start.startsWith(magic))
    if (!kind) throw new PrinterError('failed', 'A label has to be a PDF, PNG or JPG file.')
    return { disposition: 'attachment' as const, filename: `shipping-label-${order}${files.length > 1 ? `-${i + 1}` : ''}.${kind[0]}`, type: kind[1], content }
  }))
}

export async function deliver(env: Env, mail: PrinterMail, shop: string, attachments: EmailAttachment[] = []): Promise<void> {
  if (!env.EMAIL) throw new PrinterError('failed', 'Email sending isn’t set up on the server yet.')
  const files = attachments.length ? `The shipping label is attached (${attachments.length} ${attachments.length === 1 ? 'file' : 'files'}).` : ''
  try {
    await env.EMAIL.send({
      to: mail.to, from: { email: mail.from, name: shop }, ...(mail.replyTo ? { replyTo: mail.replyTo } : {}), subject: mail.subject,
      text: files ? `${mail.text}\n\n${files}` : mail.text, html: files ? `${mail.html}<p style="font:16px/1.5 Arial,sans-serif"><b>${files}</b></p>` : mail.html, ...(attachments.length ? { attachments } : {}),
    })
  } catch (e) { throw sendProblem(e) }
}

/** Sends an order that was claimed (its status is "sending") and records the result. Returns the problem, if any. */
export async function sendClaimed(env: Env, id: number, mail: PrinterMail, shop: string, labels: EmailAttachment[]): Promise<string | null> {
  let status = 'sent', problem: string | null = null
  try { await deliver(env, mail, shop, labels) } catch (e) {
    const p = e as PrinterError // deliver throws nothing else
    status = p.kind; problem = p.message
  }
  const save = () => etsyDb(env, 'rpc/etsy_printer_done', { method: 'POST', prefer: 'return=minimal', body: { p_receipt: id, p_status: status, p_problem: problem, p_to: mail.to, p_label: labels.length > 0 } })
  // If this can't be saved the order stays "sending", which later turns into "unclear"
  await save().catch(save).catch(() => console.error('Printer emails: couldn’t record a result'))
  return problem
}

export const shopName = async (env: Env) => (await readConnection(env))?.shop_name || 'Etsy shop'

/** The step after a sync: puts new personalized orders on the owner's list. One request; sends nothing. */
export async function findPrinterOrders(env: Env): Promise<void> {
  try { await etsyDb(env, 'rpc/etsy_printer_find', { method: 'POST', prefer: 'return=minimal', body: {} }) }
  catch (e) { if (!(e instanceof EtsyError && e.code === 'setup')) throw e } // migration 0023 hasn't been run
}
