import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Embute JS e CSS no HTML: o arquivo final abre com dois cliques, sem servidor. */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html']
      if (page?.type !== 'asset') throw new Error('index.html não encontrado no build')
      let html = String(page.source)
      for (const [name, f] of Object.entries(bundle)) {
        if (f.type === 'chunk') {
          const code = f.code.replace(/<\/script/gi, '<\\/script')
          html = html.replace(/<script type="module"[^>]*><\/script>/, () => `<script type="module">${code}</script>`)
          delete bundle[name]
        } else if (name.endsWith('.css')) {
          html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${f.source}</style>`)
          delete bundle[name]
        }
      }
      page.source = html
    },
  }
}

// Porta fixa de propósito: o localStorage pertence à origem (host + porta).
// Se o Vite trocasse de porta sozinho, o histórico "sumiria".
// `--mode dourado` gera a versão preta e dourada.
export default defineConfig(({ mode }) => ({
  resolve: { alias: { '#theme': fileURLToPath(new URL(`./src/themes/${mode === 'dourado' ? 'dourado' : 'padrao'}/index.tsx`, import.meta.url)) } },
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  // `--mode site` acrescenta o que o app precisa para ficar online e abrir sem internet.
  publicDir: mode === 'site' ? 'site-public' : false,
  build: { assetsInlineLimit: 10_000_000, chunkSizeWarningLimit: 2000 },
  plugins: [react(), singleFile()],
  server: { host: 'localhost', port: 5180, strictPort: true },
  preview: { host: 'localhost', port: 5180, strictPort: true },
}))
