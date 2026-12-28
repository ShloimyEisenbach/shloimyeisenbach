import { describe, expect, it } from 'vitest'
import { instagramEmbedUrl, instagramPermalink, instagramRef, isInstagramEmbedSrc } from '../src/lib/instagram'
import { sanitizeHtml, toEmbedUrl } from '../src/lib/sanitize'

describe('Instagram links', () => {
  it('reads posts, Reels and share links in their usual shapes', () => {
    expect(instagramRef('https://www.instagram.com/reel/C9xYz_Ab12/?igsh=abc')).toEqual({ kind: 'reel', code: 'C9xYz_Ab12' })
    expect(instagramRef('https://instagram.com/p/DAbc-123xy/')).toEqual({ kind: 'p', code: 'DAbc-123xy' })
    expect(instagramRef('https://www.instagram.com/reels/C9xYz_Ab12/')).toEqual({ kind: 'reel', code: 'C9xYz_Ab12' })
    expect(instagramRef('https://www.instagram.com/someone/reel/C9xYz_Ab12/')).toEqual({ kind: 'reel', code: 'C9xYz_Ab12' })
    expect(instagramRef('https://m.instagram.com/tv/B1abcdEFgh/')).toEqual({ kind: 'tv', code: 'B1abcdEFgh' })
  })
  it('rejects profiles, other sites and look-alikes', () => {
    for (const bad of ['https://www.instagram.com/someone/', 'https://www.instagram.com.evil.test/reel/C9xYz_Ab12/', 'https://evil.test/instagram.com/reel/C9xYz_Ab12', 'javascript:alert(1)', 'not a link', ''])
      expect(instagramRef(bad)).toBeNull()
  })
  it('builds the player and public addresses', () => {
    expect(instagramEmbedUrl('https://www.instagram.com/reel/C9xYz_Ab12/?igsh=x')).toBe('https://www.instagram.com/reel/C9xYz_Ab12/embed/')
    expect(instagramPermalink('https://instagram.com/p/DAbc-123xy')).toBe('https://www.instagram.com/p/DAbc-123xy/')
    expect(toEmbedUrl('https://www.instagram.com/p/DAbc-123xy/')).toBe('https://www.instagram.com/p/DAbc-123xy/embed/')
  })
  it('only lets Instagram player pages through as iframes', () => {
    expect(isInstagramEmbedSrc('https://www.instagram.com/reel/C9xYz_Ab12/embed/')).toBe(true)
    expect(isInstagramEmbedSrc('https://www.instagram.com/accounts/login/')).toBe(false)
    const html = sanitizeHtml('<p>a</p><iframe class="ig-embed" src="https://www.instagram.com/reel/C9xYz_Ab12/embed/"></iframe><iframe src="https://www.instagram.com/accounts/login/"></iframe><iframe src="https://evil.test/x"></iframe>')
    expect(html).toContain('instagram.com/reel/C9xYz_Ab12/embed/')
    expect(html).not.toContain('accounts/login')
    expect(html).not.toContain('evil.test')
  })
})

