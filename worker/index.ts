/**
 * Cloudflare Worker entry (Workers + static assets). Reuses the same handlers as the Pages
 * functions in /functions, so the site deploys either way. Static files are served straight
 * from ./dist without running this code, except for the paths in wrangler.toml run_worker_first.
 */
import { onRequest as middleware } from '../functions/_middleware'
import { onRequestGet as content } from '../functions/api/content'
import { onRequestGet as cover } from '../functions/api/cover'
import { onRequestGet as config } from '../functions/api/config'
import { onRequestPost as contact } from '../functions/api/contact'
import { onRequestPost as rsvp } from '../functions/api/rsvp'
import { onRequestPost as track } from '../functions/api/track'
import { onRequestGet as sitemap } from '../functions/sitemap.xml'
import { onRequestGet as youtube } from '../functions/api/youtube'
import { onRequestGet as instagram } from '../functions/api/instagram'
import { onRequestPost as collect } from '../functions/api/collect'
import { onRequestPost as adminUsers } from '../functions/api/admin-users'
import { onRequestGet as adminClarity } from '../functions/api/admin-clarity'
import { onRequestPost as adminEtsy } from '../functions/api/admin-etsy'
import { onRequestPost as adminEtsyManagers } from '../functions/api/admin-etsy-managers'
import { onRequestPost as etsyPrinter } from '../functions/api/etsy-printer'
import { onRequestPost as etsyReminders } from '../functions/api/etsy-reminders'
import { onRequestPost as targetIngest } from '../functions/api/target-ingest'
import { onRequestPost as amazon } from '../functions/api/amazon'
import { onRequestGet as amazonCallback } from '../functions/api/amazon-callback'
import { onRequestGet as etsyCallback } from '../functions/api/etsy-callback'
import { onRequestPost as shortCreate, openShortLink } from '../functions/api/short'
import { onRequestGet as reactGet, onRequestPost as reactPost } from '../functions/api/react'
import { json, withSecurity, type Env } from '../functions/_lib'
import { afterAdmin, guard, trustHandler } from '../functions/_guard'
import { runEtsySync } from '../functions/_etsy-sync'
import { afterEtsySync } from '../functions/_etsy-after-sync'
import { REMINDER_CRON, sendReminders } from '../functions/_etsy-reminders'
import { AMAZON_CRON, amazonTimer } from '../functions/_amazon-sync'
import { isEtsyHost } from '../src/lib/etsyHost'

type Handler = (ctx: any) => Promise<Response> | Response
const routes: Record<string, Partial<Record<string, Handler>>> = {
  '/api/content': { GET: content },
  '/api/config': { GET: config },
  '/api/cover': { GET: cover },
  '/api/contact': { POST: contact },
  '/api/rsvp': { POST: rsvp },
  '/api/track': { POST: track },
  '/sitemap.xml': { GET: sitemap },
  '/api/youtube': { GET: youtube },
  '/api/instagram': { GET: instagram },
  '/api/collect': { POST: collect },
  '/api/admin/users': { POST: adminUsers },
  '/api/admin/clarity': { GET: adminClarity },
  '/api/admin/etsy': { POST: adminEtsy },
  '/api/admin/etsy-managers': { POST: adminEtsyManagers },
  '/api/etsy/shop': { POST: adminEtsy },
  '/api/etsy/printer': { POST: etsyPrinter },
  '/api/etsy/reminders': { POST: etsyReminders },
  '/api/etsy/callback': { GET: etsyCallback },
  '/api/amazon': { POST: amazon },
  '/api/amazon/callback': { GET: amazonCallback },
  '/api/target/ingest': { POST: targetIngest },
  '/api/short': { POST: shortCreate },
  '/api/admin/trust': { POST: trustHandler },
  '/api/react': { GET: reactGet, POST: reactPost },
}

/** All the Etsy dashboard's own address answers. The rest of the site's API, the admin's included, is only on the main address. */
const ETSY_HOST_API = new Set(['/api/config', '/api/etsy/shop', '/api/etsy/printer', '/api/etsy/reminders', '/api/amazon', '/api/amazon/callback'])

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const context = { request, env, waitUntil: (p: Promise<unknown>) => ctx.waitUntil(p), next: () => env.ASSETS.fetch(request), params: {}, data: {} }
    const stop = await guard(request, env, context.waitUntil)
    if (stop) return stop
    if (isEtsyHost(url.hostname) && !ETSY_HOST_API.has(url.pathname)) {
      return url.pathname.startsWith('/api/') || url.pathname === '/sitemap.xml' ? json({ error: 'Not found' }, 404) : withSecurity(await env.ASSETS.fetch(request))
    }
    const route = routes[url.pathname]
    if (route) {
      const h = route[request.method]
      const res = h ? await h(context) : json({ error: 'Method not allowed' }, 405)
      if (url.pathname.startsWith('/api/admin/')) ctx.waitUntil(afterAdmin(request, env, res))
      return res
    }
    if (url.pathname.startsWith('/s/') && request.method === 'GET') return openShortLink(context)
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404)
    // Detail pages: serve the app shell with real title/description/preview tags injected
    return middleware(context as never)
  },
  /** Runs on the timers in wrangler.toml ([triggers]) */
  async scheduled(event: ScheduledController, env: Env): Promise<void> {
    if (event.cron === REMINDER_CRON) return sendReminders(env)
    if (event.cron === AMAZON_CRON) return amazonTimer(env, event.scheduledTime)
    await afterEtsySync(env, await runEtsySync(env, Math.floor(event.scheduledTime / 1000)))
  },
} satisfies ExportedHandler<Env>
