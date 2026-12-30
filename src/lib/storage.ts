/**
 * Storage rules:
 * - `local` (kept on the device) holds only site preferences like light/dark mode. Never anything a visitor makes.
 * - `tab` holds everything made in the tools. It lives only in the current browser tab and is gone when the
 *   tab is closed, so the next person using the same device can't see it. Nothing here touches a server.
 */
export const local = {
  get<T>(key: string, fallback: T): T {
    try { const v = localStorage.getItem('se:' + key); return v ? (JSON.parse(v) as T) : fallback } catch { return fallback }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem('se:' + key, JSON.stringify(value)) } catch { /* quota or private mode */ }
  },
  remove(key: string) { try { localStorage.removeItem('se:' + key) } catch { /* */ } },
}

const mem = new Map<string, string>()
export const tab = {
  get<T>(key: string, fallback: T): T {
    try { const v = sessionStorage.getItem('se:' + key) ?? mem.get(key); return v ? (JSON.parse(v) as T) : fallback } catch { return fallback }
  },
  set(key: string, value: unknown) {
    const v = JSON.stringify(value)
    try { sessionStorage.setItem('se:' + key, v) } catch { mem.set(key, v) /* too big or blocked: keep in memory */ }
  },
  remove(key: string) { mem.delete(key); try { sessionStorage.removeItem('se:' + key) } catch { /* */ } },
}

export interface SavedProject<T = unknown> { id: string; tool: string; name: string; updated: number; data: T }

/** Named projects for the current tab only. */
export const projects = {
  async put<T>(p: SavedProject<T>) { const all = tab.get<SavedProject[]>('projects', []).filter((x) => x.id !== p.id); tab.set('projects', [p, ...all]) },
  async list<T>(tool: string): Promise<SavedProject<T>[]> { return tab.get<SavedProject<T>[]>('projects', []).filter((p) => p.tool === tool).sort((a, b) => b.updated - a.updated) },
  async remove(id: string) { tab.set('projects', tab.get<SavedProject[]>('projects', []).filter((p) => p.id !== id)) },
}

const RECENT = 'recent-tools'
export const recentTools = {
  get: () => tab.get<string[]>(RECENT, []),
  push(slug: string) { tab.set(RECENT, [slug, ...recentTools.get().filter((s) => s !== slug)].slice(0, 6)) },
}

/** Tools the visitor starred. Only the names of tools, kept on this device because they asked for it. */
const FAV = 'favorite-tools'
export const favoriteTools = {
  get: () => local.get<string[]>(FAV, []),
  has: (slug: string) => favoriteTools.get().includes(slug),
  toggle(slug: string) {
    const all = favoriteTools.get(), next = all.includes(slug) ? all.filter((s) => s !== slug) : [slug, ...all]
    local.set(FAV, next)
    return next
  },
}

/** Older versions kept tool data on the device. Erase it so nobody else on this device can see it. */
export function eraseOldDeviceData() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (k && /^se:(tool:|use:|recent-tools)/.test(k)) localStorage.removeItem(k)
    }
  } catch { /* */ }
  try { indexedDB.deleteDatabase('se-projects') } catch { /* */ }
}
