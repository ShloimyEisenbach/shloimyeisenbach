import { useEffect } from 'react'

const SITE = 'Shloimy Eisenbach'
function setMeta(attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el) }
  el.content = value
}

/** Client-side meta for in-app navigation. Crawlers get server-injected tags from functions/_middleware.ts. */
export function useMeta(title?: string, description?: string, image?: string | null) {
  useEffect(() => {
    const t = title ? `${title} — ${SITE}` : `${SITE} — Always creating. Always exploring.`
    document.title = t
    const desc = description || 'Projects, creative work, ideas and free online tools by Shloimy Eisenbach.'
    setMeta('name', 'description', desc)
    setMeta('property', 'og:title', t)
    setMeta('property', 'og:description', desc)
    setMeta('property', 'og:url', location.origin + location.pathname)
    setMeta('property', 'og:image', image || location.origin + '/og.png')
    setMeta('name', 'twitter:card', 'summary_large_image')
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link) }
    link.href = location.origin + location.pathname
  }, [title, description, image])
}
