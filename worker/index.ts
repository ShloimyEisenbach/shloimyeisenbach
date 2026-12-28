/**
 * Cloudflare Worker entry (Workers + static assets). Reuses the same handlers as the Pages
 * functions in /functions, so the site deploys either way. Static files are served straight
 * from ./dist without running this code, except for the paths in wrangler.toml run_worker_first.
 */
import { onRequest as middleware } from '../functions/_middleware'
import { onRequestGet as content } from '../functions/api/content'
import { onRequestGet as config } from '../functions/api/config'
import { onRequestPost as contact } from '../functions/api/contact'
import { onRequestPost as track } from '../functions/api/track'
import { onRequestGet as sitemap } from '../functions/sitemap.xml'
import { onRequestGet as youtube } from '../functions/api/youtube'
import { onRequestPost as collect } from '../functions/api/collect'
import { onRequestPost as adminUsers } from '../functions/api/admin-users'
import { onRequestGet as adminClarity } from '../functions/api/admin-clarity'
import { onRequestPost as adminEtsy } from '../functions/api/admin-etsy'
import { onRequestGet as etsyCallback } from '../functions/api/etsy-callback'
import { onRequestPost as shortCreate, openShortLink } from '../functions/api/short'
import { onRequestGet as reactGet, onRequestPost as reactPost } from '../functions/api/react'
import { json, type Env } from '../functions/_lib'
import { afterAdmin, guard, trustHandler } from '../functions/_guard'
import { runEtsySync } from '../functions/_etsy-sync'

type Handler = (ctx: any) => Promise<Response> | Response
const routes: Record<string, Partial<Record<string, Handler>>> = {
  '/api/content': { GET: content },
  '/api/config': { GET: config },
  '/api/contact': { POST: contact },
  '/api/track': { POST: track },
  '/sitemap.xml': { GET: sitemap },
  '/api/youtube': { GET: youtube },
  '/api/collect': { POST: collect },
  '/api/admin/users': { POST: adminUsers },
  '/api/admin/clarity': { GET: adminClarity },
  '/api/admin/etsy': { POST: adminEtsy },
  '/api/etsy/callback': { GET: etsyCallback },
  '/api/short': { POST: shortCreate },
  '/api/admin/trust': { POST: trustHandler },
  '/api/react': { GET: reactGet, POST: reactPost },
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const context = { request, env, waitUntil: (p: Promise<unknown>) => ctx.waitUntil(p), next: () => env.ASSETS.fetch(request), params: {}, data: {} }
    const stop = await guard(request, env, context.waitUntil)
    if (stop) return stop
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
  /** Runs on the timer in wrangler.toml ([triggers]) */
  async scheduled(event: ScheduledController, env: Env): Promise<void> {
    await runEtsySync(env, Math.floor(event.scheduledTime / 1000))
  },
} satisfies ExportedHandler<Env>
