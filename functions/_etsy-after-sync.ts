import { findPrinterOrders } from './_etsy-printer'
import { type SyncResult } from './_etsy-sync'
import { type Env } from './_lib'

/**
 * Runs after every sync, from the timer (worker/index.ts) and from "Sync now" (api/admin-etsy.ts).
 * Each step stands alone: one that fails is logged and never stops the others. Steps run again and again,
 * so each must make sure itself that it handles an order only once. The free Cloudflare plan allows
 * 50 requests per run and a full sync can use most of them, so keep steps to a few requests.
 */
const steps: [string, (env: Env, result: SyncResult) => Promise<void>][] = [
  ['printer orders', findPrinterOrders],
]

export async function afterEtsySync(env: Env, result: SyncResult): Promise<void> {
  if (result.state !== 'ran') return
  for (const [name, step] of steps) {
    try { await step(env, result) } catch (e) { console.error(`After the Etsy sync: ${name} failed:`, e instanceof Error ? e.message : 'unknown') }
  }
}
