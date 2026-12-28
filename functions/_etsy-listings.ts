import { type Env } from './_lib'
import { ETSY_API, etsyDb, EtsyError, getEtsyAccess, type EtsyAccess } from './_etsy'

/**
 * Saves a change to one Etsy listing's title, price or stock (action "update_listing" in api/admin-etsy.ts).
 * Reads the listing from Etsy first and saves only if what the owner saw is still true, so an old screen
 * can't undo a sale or an edit made on Etsy. Prices are whole hundredths (2400 = 24.00).
 * Docs: https://developer.etsy.com/documentation/tutorials/listings/
 */
export interface ListingFields { title?: string; price?: number; quantity?: number }
/** The person making the edit. */
export interface Editor { id: string | null; email: string; owner: boolean }
/** A price change this large (30%) is often a slipped digit. Same number as BIG_PRICE in src/admin/etsy/data.ts. */
const BIG_PRICE = 0.3
const MAX_DAY = 200 // price edits of one listing in 24 hours
const isBig = (from: number, to: number) => Math.abs(to - from) >= from * BIG_PRICE
/** Same names as the columns of etsy_listings. */
export interface SavedListing { listing_id: number; title: string; state: string; quantity: number; price: number; currency: string; views: number; favorites: number; url: string | null }

/** A refusal with a sentence that can be shown as it is. Never 401 or 403: those count as break-in attempts (_guard.ts). */
class Refuse extends Error { constructor(public status: 400 | 404 | 409 | 502 | 503, message: string, /** What Etsy has right now, when the screen was out of date. */ public current?: SavedListing) { super(message) } }

interface Money { amount: number; divisor: number; currency_code: string }
interface Offering { quantity: number; is_enabled: boolean; price: Money; readiness_state_id?: number | null }
interface Inventory {
  products: { sku?: string; property_values?: unknown[]; is_deleted?: boolean; offerings: Offering[] }[]
  price_on_property?: number[]; quantity_on_property?: number[]; sku_on_property?: number[]; readiness_state_on_property?: number[]
}
interface Listing { listing_id: number; shop_id: number; title: string; state: string; quantity: number; price: Money; views?: number; num_favorers?: number; url?: string; has_variations?: boolean }

const FIELDS = ['title', 'price', 'quantity'] as const
const NAMES = { title: 'title', price: 'price', quantity: 'stock' }
const hundredths = (m: Money) => Math.round((m.amount * 100) / m.divisor)

/** Etsy can send titles with characters written as codes (&#39; for an apostrophe). */
export const plainTitle = (s: string) => s.replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|(quot|apos|lt|gt|amp));/gi, (all, dec, hex, name) => {
  if (name) return ({ quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' } as Record<string, string>)[name.toLowerCase()]
  const n = dec ? Number(dec) : parseInt(hex, 16)
  return n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : all
}).trim()

function readInput(body: unknown) {
  const b = (body ?? {}) as { listing_id?: unknown; expected?: unknown; changes?: unknown }
  const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
  if (!Number.isSafeInteger(b.listing_id) || (b.listing_id as number) <= 0) throw new Refuse(400, 'Unknown listing.')
  if (!isObject(b.changes) || !isObject(b.expected) || !Object.keys(b.changes).length) throw new Refuse(400, 'There’s nothing to save.')
  const changes: ListingFields = {}, expected: ListingFields = {}
  for (const k of Object.keys(b.changes)) {
    if (!(FIELDS as readonly string[]).includes(k)) throw new Refuse(400, 'Only the title, price and stock can be changed here.')
    const f = k as (typeof FIELDS)[number], to = b.changes[f], was = b.expected[f]
    if (f === 'title') {
      if (typeof to !== 'string' || !to.trim() || to.trim().length > 140) throw new Refuse(400, 'A title needs 1 to 140 characters.')
      if (typeof was !== 'string') throw new Refuse(400, 'Reload the page and try again.')
      changes.title = to.trim(); expected.title = plainTitle(was)
      continue
    }
    if (f === 'price' && (!Number.isSafeInteger(to) || (to as number) <= 0)) throw new Refuse(400, 'Enter a price above zero.')
    // Zero would mark the listing sold out, and bringing it back can cost a listing fee
    if (f === 'quantity' && (!Number.isSafeInteger(to) || (to as number) < 1 || (to as number) > 999)) throw new Refuse(400, 'Stock has to be from 1 to 999. To stop selling an item, deactivate it on Etsy.')
    if (!Number.isSafeInteger(was)) throw new Refuse(400, 'Reload the page and try again.')
    changes[f] = to as number; expected[f] = was as number
  }
  return { id: b.listing_id as number, changes, expected, sure: (b as { confirm_big_price?: unknown }).confirm_big_price === true }
}

async function etsy<T>(a: EtsyAccess, path: string, write?: { method: string; type: string; body: string }): Promise<T> {
  const r = await fetch(`${ETSY_API}${path}`, {
    method: write?.method ?? 'GET', signal: AbortSignal.timeout(12_000), ...(write ? { body: write.body } : {}),
    headers: { 'x-api-key': a.apiKey, authorization: `Bearer ${a.accessToken}`, ...(write ? { 'content-type': write.type } : {}) },
  }).catch(() => null)
  // A write that got no clear answer may still have gone through
  if (!r || r.status >= 500) throw new Refuse(502, write ? 'Etsy didn’t confirm the change. Check the listing on Etsy before trying again.' : 'Couldn’t reach Etsy. Try again in a few minutes.')
  if (r.status === 429) throw new Refuse(503, 'Etsy’s request limit was reached. Try again later.')
  if (r.status === 401 || r.status === 403) throw new Refuse(409, 'Etsy didn’t allow this. Disconnect and connect your shop again in Site settings, and approve editing listings.')
  if (r.status === 404) throw new Refuse(404, 'That listing isn’t on Etsy any more.')
  if (!r.ok) throw new Refuse(write ? 409 : 502, write ? 'Etsy didn’t accept the change. Edit this listing on Etsy instead.' : 'Etsy couldn’t open this listing.')
  const j = await r.json().catch(() => null)
  if (!j) throw new Refuse(502, write ? 'Etsy didn’t confirm the change. Check the listing on Etsy before trying again.' : 'Etsy couldn’t open this listing.')
  return j as T
}

/** The one price and stock of a listing without variations, or null when it has variations. */
function only(inv: Inventory) {
  const p = (inv.products ?? []).filter((x) => !x.is_deleted)
  const o = p[0]?.offerings ?? []
  return p.length === 1 && !p[0].property_values?.length && o.length === 1 && o[0].price?.divisor > 0 ? { product: p[0], offering: o[0] } : null
}

/** The price before the managers' own edits of the last 24 hours, so a big change can't be made in small steps. */
async function priceBefore(env: Env, id: number, now: number): Promise<number> {
  const since = new Date(Date.now() - 86400_000).toISOString()
  const rows = await etsyDb<{ by_owner: boolean; price_from: number; price_to: number }>(env, `etsy_edits?listing_id=eq.${id}&price_to=not.is.null&at=gt.${since}&select=by_owner,price_from,price_to&order=at.desc,id.desc&limit=${MAX_DAY}`)
  // With part of the day missing, the starting price is unknown
  if (rows.length >= MAX_DAY) throw new Refuse(409, 'This price was changed too many times today. Ask the owner to make this change.')
  let price = now
  for (const r of rows) {
    if (Number(r.price_to) !== price) continue // never reached Etsy, or was replaced
    if (r.by_owner) break
    price = Number(r.price_from)
  }
  return price
}

export async function updateListing(env: Env, body: unknown, editor: Editor): Promise<{ status: number; body: { listing: SavedListing } | { error: string; listing?: SavedListing } }> {
  /** The listing after its price and stock were saved, for when the title then fails. */
  let savedStock: SavedListing | undefined
  let logged: number | undefined
  const outcome = async (o: string) => { if (logged !== undefined) await etsyDb(env, `etsy_edits?id=eq.${logged}`, { method: 'PATCH', prefer: 'return=minimal', body: { outcome: o } }).catch(() => {}) }
  try {
    const { id, changes, expected, sure } = readInput(body)
    const access = await getEtsyAccess(env)
    if (!access) throw new Refuse(409, 'Connect your Etsy shop in Site settings first.')

    const listing = await etsy<Listing>(access, `/listings/${id}`)
    if (Number(listing.shop_id) !== access.shopId) throw new Refuse(404, 'That listing isn’t in your shop.')
    if (!['active', 'inactive', 'draft'].includes(listing.state)) throw new Refuse(409, 'This listing is sold out or expired. Renew it on Etsy first, because that can cost a listing fee.')
    const out: SavedListing = {
      listing_id: id, title: plainTitle(listing.title), state: listing.state, quantity: listing.quantity, price: hundredths(listing.price), currency: listing.price.currency_code,
      views: listing.views ?? 0, favorites: listing.num_favorers ?? 0, url: listing.url ?? null,
    }

    let inv: Inventory | null = null, one: ReturnType<typeof only> = null
    if (changes.price !== undefined || changes.quantity !== undefined) {
      if (listing.has_variations) throw new Refuse(409, 'This listing has variations, so its price and stock have to be changed on Etsy.')
      // Read last, right before saving: Etsy replaces price and stock together, so an old stock number would undo a sale
      inv = await etsy<Inventory>(access, `/listings/${id}/inventory?legacy=false`)
      one = only(inv)
      if (!one) throw new Refuse(409, 'This listing has variations, so its price and stock have to be changed on Etsy.')
      out.price = hundredths(one.offering.price); out.quantity = one.offering.quantity; out.currency = one.offering.price.currency_code
    }
    const moved = FIELDS.filter((f) => changes[f] !== undefined && out[f] !== expected[f])
    if (moved.length) throw new Refuse(409, `The ${moved.map((f) => NAMES[f]).join(' and ')} changed on Etsy since the last sync. The newest values are filled in now, so check them and try again.`, out)

    const newPrice = changes.price !== undefined && changes.price !== out.price ? changes.price : null
    const newStock = changes.quantity !== undefined && changes.quantity !== out.quantity ? changes.quantity : null
    const newTitle = changes.title !== undefined && changes.title !== out.title ? changes.title : null
    if (newPrice === null && newStock === null && newTitle === null) return { status: 200, body: { listing: out } }
    if (one && changes.price !== undefined && !Number.isInteger((changes.price * one.offering.price.divisor) / 100)) throw new Refuse(400, `${out.currency} prices can’t have that many decimals.`)
    try {
      if (newPrice !== null) {
        if (editor.owner) { if (isBig(out.price, newPrice) && !sure) throw new Refuse(409, 'This is a big price change. Review it again and tick the box to confirm.', out) }
        else if (isBig(out.price, newPrice) || isBig(await priceBefore(env, id, out.price), newPrice)) throw new Refuse(409, 'Managers can’t change a price by 30% or more within a day. Ask the owner to make this change.', out)
      }
      const [row] = await etsyDb<{ id: number }>(env, 'etsy_edits?select=id', { method: 'POST', body: {
        user_id: editor.id, email: editor.email, by_owner: editor.owner, listing_id: id, listing_title: out.title, currency: out.currency,
        ...(newTitle === null ? {} : { title_from: out.title, title_to: newTitle }), ...(newPrice === null ? {} : { price_from: out.price, price_to: newPrice }), ...(newStock === null ? {} : { quantity_from: out.quantity, quantity_to: newStock }),
      } })
      logged = row?.id
    } catch (e) {
      // No record, no edit by a manager. The owner can always edit, also before migration 0020 has been run.
      if (!(e instanceof EtsyError)) throw e
      if (!editor.owner) throw new Refuse(503, e.code === 'setup' ? 'Editing isn’t ready yet. Ask the owner to run migration 0020_etsy_edit_log.sql.' : 'Couldn’t record this change, so nothing was saved. Try again.')
    }

    if (inv && one && (newPrice !== null || newStock !== null)) {
      const { divisor } = one.offering.price
      const price = changes.price ?? out.price
      const { quantity, is_enabled, readiness_state_id } = one.offering
      const saved = only(await etsy<Inventory>(access, `/listings/${id}/inventory?legacy=false`, {
        method: 'PUT', type: 'application/json', body: JSON.stringify({
          products: [{ sku: one.product.sku ?? '', property_values: [], offerings: [{ price: changes.price === undefined ? one.offering.price.amount / divisor : price / 100, quantity: changes.quantity ?? quantity, is_enabled, ...(readiness_state_id ? { readiness_state_id } : {}) }] }],
          price_on_property: [], quantity_on_property: [], sku_on_property: [], readiness_state_on_property: [],
        }),
      }))
      if (!saved) throw new Refuse(502, 'Etsy didn’t confirm the change. Check the listing on Etsy before trying again.')
      out.price = hundredths(saved.offering.price); out.quantity = saved.offering.quantity
      savedStock = { ...out }
    }
    if (newTitle !== null) {
      const saved = await etsy<Listing>(access, `/shops/${access.shopId}/listings/${id}`, { method: 'PATCH', type: 'application/x-www-form-urlencoded', body: new URLSearchParams({ title: newTitle }).toString() })
      out.title = plainTitle(saved.title ?? newTitle)
    }
    await outcome('saved')
    return { status: 200, body: { listing: out } }
  } catch (e) {
    await outcome(savedStock ? 'partly' : e instanceof Refuse && e.status !== 502 ? 'failed' : 'unclear')
    if (e instanceof Refuse) {
      const listing = savedStock ?? e.current
      return { status: e.status, body: { error: savedStock ? `The price and stock were saved, but the title wasn’t. ${e.message}` : e.message, ...(listing ? { listing } : {}) } }
    }
    if (e instanceof EtsyError) return { status: 503, body: { error: e.code === 'reconnect' ? 'Etsy ended the connection. Connect your shop again in Site settings.' : 'Couldn’t reach Etsy. Try again in a few minutes.' } }
    throw e
  }
}
