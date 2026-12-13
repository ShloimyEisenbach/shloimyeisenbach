/** LocalStorage for light prefs, IndexedDB for larger local projects. Nothing here touches a server. */
export const local = {
  get<T>(key: string, fallback: T): T {
    try { const v = localStorage.getItem('se:' + key); return v ? (JSON.parse(v) as T) : fallback } catch { return fallback }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem('se:' + key, JSON.stringify(value)) } catch { /* quota or private mode */ }
  },
  remove(key: string) { try { localStorage.removeItem('se:' + key) } catch { /* */ } },
}

const DB = 'se-projects'
const STORE = 'projects'
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
export interface SavedProject<T = unknown> { id: string; tool: string; name: string; updated: number; data: T }

export const idb = {
  async put<T>(p: SavedProject<T>) {
    const db = await open()
    await new Promise<void>((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(p, p.id); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error) })
  },
  async list<T>(tool: string): Promise<SavedProject<T>[]> {
    const db = await open()
    return new Promise((res, rej) => {
      const out: SavedProject<T>[] = []
      const req = db.transaction(STORE).objectStore(STORE).openCursor()
      req.onsuccess = () => { const c = req.result; if (c) { if ((c.value as SavedProject).tool === tool) out.push(c.value); c.continue() } else res(out.sort((a, b) => b.updated - a.updated)) }
      req.onerror = () => rej(req.error)
    })
  },
  async remove(id: string) {
    const db = await open()
    await new Promise<void>((res) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(id); tx.oncomplete = () => res() })
  },
}

const RECENT = 'recent-tools'
export const recentTools = {
  get: () => local.get<string[]>(RECENT, []),
  push(slug: string) { local.set(RECENT, [slug, ...recentTools.get().filter((s) => s !== slug)].slice(0, 6)) },
}
