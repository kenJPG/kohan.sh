import { defineConfig, type Plugin } from 'vite'

/** Writes the stylesheet into the page, so nothing is ever shown without it, and has the island's code fetched early. */
const inlineStyles = (): Plugin => ({
  name: 'inline-styles',
  apply: 'build',
  enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle = {} }) {
      for (const [file, item] of Object.entries(bundle)) {
        if (item.type === 'chunk' && item.name === 'world') {
          html = html.replace('</head>', () => `  <link rel="modulepreload" crossorigin href="./${file}">\n</head>`)
        }
        if (item.type !== 'asset' || !file.endsWith('.css')) continue
        const link = new RegExp(`<link rel="stylesheet"[^>]*${file}">`)
        if (!link.test(html)) continue // it belongs to the other page
        // Its paths were written from inside assets/.
        const css = String(item.source).replace(/url\((["']?)\.\.\//g, 'url($1./')
        html = html.replace(link, () => `<style>${css.trim()}</style>`)
        delete bundle[file]
      }
      return html
    },
  },
})

export default defineConfig({
  base: './',
  plugins: [inlineStyles()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Rollup >= 4.60 misclassifies the injected modulepreload polyfill import
    // as a source-phase import and fails the build. Every browser that
    // supports ES modules also supports modulepreload natively, so the
    // polyfill is unnecessary — skip the injection.
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        main: './index.html',
        phone: './phone.html'
      }
    }
  }
})
