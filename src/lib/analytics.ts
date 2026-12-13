/** Anonymous, aggregated counts only: no cookies, no IDs, no IPs stored. One ping per item per session. */
const sent = new Set<string>()
export function track(kind: 'tool' | 'page', key: string) {
  const k = kind + ':' + key
  if (sent.has(k) || import.meta.env.DEV) return
  try { if (sessionStorage.getItem('t:' + k)) return; sessionStorage.setItem('t:' + k, '1') } catch { /* */ }
  sent.add(k)
  const body = JSON.stringify({ kind, key })
  if (navigator.sendBeacon) navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }))
  else fetch('/api/track', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {})
}
