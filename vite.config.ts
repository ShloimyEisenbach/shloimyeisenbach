import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

/** Asks for the main typeface together with the page, so words appear in it from the start. */
const preloadFont: Plugin = {
  name: 'preload-font',
  transformIndexHtml: { order: 'post', handler: (_html, ctx) => Object.keys(ctx.bundle ?? {}).filter((f) => /inter-latin-opsz-normal.*\.woff2$/.test(f)).map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: '/' + f, crossorigin: '' }, injectTo: 'head' as const })) },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadFont],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 900 },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts?(x)'] },
} as any)
