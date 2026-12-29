import { db } from '../api'
import { all } from '../etsy/load'
import { newYorkDay, plusDays, type AdsRow, type Book, type Competitor, type DayInfo, type Price, type Product, type SalesRow, type Source, type Sync } from './data'

const BACK = 120 // days shown on the page; everything older stays saved
export async function loadBook(): Promise<Book> {
  const from = plusDays(newYorkDay(), -BACK)
  const [products, competitors, days, sync, done] = await Promise.all([
    all<Product>((a, b) => db().from('amazon_products').select('*').order('slot').range(a, b)),
    all<Competitor>((a, b) => db().from('amazon_competitors').select('*').order('slot').range(a, b)),
    all<DayInfo>((a, b) => db().from('amazon_days').select('*').gte('day', from).order('day').order('kind').range(a, b)),
    all<Sync>((a, b) => db().from('amazon_sync').select('source,state,next_try_at,last_try_at,last_success_at,verified_at,last_error,note').order('source').range(a, b)),
    all<{ task: string }>((a, b) => db().from('amazon_done').select('task').order('task').range(a, b)),
  ])
  const own = products.map((p) => p.asin), every = [...new Set([...own, ...competitors.map((c) => c.asin)])]
  const [sales, ads, prices] = !own.length ? [[], [], []] : await Promise.all([
    all<SalesRow>((a, b) => db().from('amazon_sales').select('*').in('asin', own).gte('day', from).order('day').order('asin').range(a, b)),
    all<AdsRow>((a, b) => db().from('amazon_ads').select('*').in('asin', own).gte('day', from).order('day').order('asin').range(a, b)),
    all<Price>((a, b) => db().from('amazon_prices').select('*').in('asin', every).gte('day', from).order('day').order('asin').range(a, b)),
  ])
  return { products, competitors, days, sync, done: done.map((d) => d.task), sales, ads, prices }
}
/** The ASINs that sold most on the newest day, to choose products from. */
export async function bestSellers(day: string): Promise<SalesRow[]> {
  const { data } = await db().from('amazon_sales').select('*').eq('day', day).order('sales', { ascending: false, nullsFirst: false }).limit(12)
  return (data ?? []) as SalesRow[]
}
export async function priceHistory(asin: string): Promise<Price[]> {
  return all<Price>((a, b) => db().from('amazon_prices').select('*').eq('asin', asin).order('day', { ascending: false }).range(a, b))
}

export interface Account { connected: boolean; needs_reconnect: boolean; account: string | null; has_account: boolean; expires_at: string | null; client_id_end: string }
export interface Status { callback_url: string; seller: Account | null; ads: Account | null }
/** Asks the server with the owner's own sign-in. Throws a sentence to show as it is. */
export async function ask<T = { ok?: boolean; error?: string | null }>(body: { action: string; source?: Source; [k: string]: unknown }): Promise<T> {
  const { data } = await db().auth.getSession()
  const r = await fetch('/api/amazon', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` }, body: JSON.stringify(body) }).catch(() => null)
  const j = r && ((await r.json().catch(() => null)) as (T & { error?: string }) | null)
  if (!r || !j) throw new Error('Couldn’t reach the server. Try again in a minute.')
  if (!r.ok) throw new Error(j.error || 'That didn’t work. Try again.')
  return j
}
