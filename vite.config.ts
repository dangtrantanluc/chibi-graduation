import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

/**
 * The 3D scene is a lazy chunk, so the browser would only ask for it once the
 * first chunk has arrived and run. Name it in the journey page itself, so both
 * come down together. (Only the world page loads the scene — never the letter.)
 */
function preloadScene(): Plugin {
  let base = '/'
  return {
    name: 'preload-scene',
    apply: 'build',
    configResolved(cfg) {
      base = cfg.base
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        // the scene belongs to the journey entry (journey/index.html), not the landing letter
        if (!ctx.filename.replace(/\\/g, '/').includes('/journey/index.html')) return html
        const chunk = Object.values(ctx.bundle ?? {}).find((c) => c.type === 'chunk' && c.isDynamicEntry && c.facadeModuleId?.endsWith('/three/Experience.tsx'))
        if (!chunk) return html
        return { html, tags: [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `${base}${chunk.fileName}` }, injectTo: 'head' }] }
      },
    },
  }
}

export default defineConfig({
  // GitHub Pages project site: served under /chibi-graduation/. An absolute base keeps
  // shared assets (lantern.svg, img/) resolving from both the letter (/) and the world (/the-gioi/).
  base: '/chibi-graduation/',
  plugins: [react(), preloadScene()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      input: {
        // the letter at the root (nhập tên + thiệp tĩnh), the journey one level in
        // (relative to the project root; Vite resolves these for us)
        main: 'index.html',
        world: 'journey/index.html',
      },
    },
  },
})
