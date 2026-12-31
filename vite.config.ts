import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

/** Asks for the main typeface together with the page, so words appear in it from the start. */
const preloadFont: Plugin = {
  name: 'preload-font',
  transformIndexHtml: { order: 'post', handler: (_html, ctx) => Object.keys(ctx.bundle ?? {}).filter((f) => /inter-latin-opsz-normal.*\.woff2$/.test(f)).map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: '/' + f, crossorigin: '' }, injectTo: 'head' as const })) },
}

/**
 * Tells the first script (public/theme-init.js) which files each main page opens with: its picture, its code and its 3D scene.
 * It asks for them while the page itself is still arriving, so they don't wait for one another.
 */
const PAGES: Record<string, [string, string | null]> = { '/': ['Home', null], '/tools': ['Tools', 'tools'], '/simcha': ['Simcha', 'simcha'], '/studio': ['Studio', 'work'], '/about': ['About', 'about'], '/contact': ['Contact', 'contact'] }
const openFast: Plugin = {
  name: 'open-fast',
  transformIndexHtml: { order: 'post', handler: (_html, ctx) => {
    const out = Object.values(ctx.bundle ?? {}), code = out.flatMap((c) => c.type === 'chunk' ? [c] : [])
    if (!out.length) return []
    const file = (re: RegExp) => out.filter((f) => re.test(f.fileName)).map((f) => f.fileName)
    const entry = new Set<string>(), walk = (name: string, into: Set<string>) => { const c = code.find((x) => x.fileName === name); if (!c || into.has(name) || entry.has(name)) return; into.add(name); c.imports.forEach((i) => walk(i, into)) }
    const all = (src: string) => { const s = new Set<string>(), c = code.find((x) => x.facadeModuleId?.endsWith(src)); if (c) walk(c.fileName, s); return [...s] }
    for (const c of code.filter((x) => x.isEntry)) { const s = new Set<string>(); walk(c.fileName, s); s.forEach((n) => entry.add(n)) }
    const models = file(/\/models-[\w-]+\.bin$/), scene = [...all('/mind/pages.ts'), ...models], mind = [...all('/mind/scene.ts'), ...models]
    const map = Object.fromEntries(Object.entries(PAGES).map(([path, [page, still]]) => [path, {
      picture: still ? file(new RegExp(`/page-${still}-[\\w-]+\\.webp$`))[0] : [file(/\/poster-phone-/)[0], file(/\/poster-desk-/)[0]], code: all(`/pages/${page}.tsx`), scene: still ? scene : mind,
    }]))
    return [{ tag: 'meta', attrs: { name: 'open', content: JSON.stringify(map) }, injectTo: 'head-prepend' as const }]
  } },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadFont, openFast],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 900 },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts?(x)'] },
} as any)
