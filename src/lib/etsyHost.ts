/**
 * The Etsy dashboard's own address. The same Worker serves it, but there it shows only the dashboard
 * (src/etsy/EtsyPortal.tsx) and answers only the few /api paths it needs (worker/index.ts).
 * When changing it, also change public/_headers and the README, and add the address in Cloudflare and Supabase.
 */
export const ETSY_HOST = 'shop.shloimyeisenbach.com'
export const isEtsyHost = (hostname: string) => hostname.toLowerCase() === ETSY_HOST
