import type { Env } from './_lib'
import { EtsyError } from './_etsy'
import { findPrinterOrders } from './_etsy-printer'
import type { SyncResult } from './_etsy-sync'

/**
 * What happens after every sync, from the timer and from "Sync now". Each step stands alone: one that fails
 * never stops the next, or the sync. A step can run many times for the same order, so it must remember in
 * its own table what it has already done. Keep each to a few requests: the free Cloudflare plan allows 50 per run,
 * and a full sync uses most of them.
 */
const STEPS: [string, (env: Env, result: SyncResult) => Promise<unknown>][] = [
  // Puts new personalized orders on the owner's Printer list (migration 0023)
  ['printer orders', findPrinterOrders],
]

export async function afterEtsySync(env: Env, result: SyncResult): Promise<void> {
  for (const [name, step] of STEPS) {
    try { await step(env, result) } catch (e) {
      if (e instanceof EtsyError && e.code === 'setup') continue // its migration hasn't been run yet
      console.error(`After the Etsy sync: ${name} failed:`, e instanceof Error ? e.message : 'unknown')
    }
  }
}
