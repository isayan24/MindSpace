import { defineConfig, type Plugin } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { nitro } from 'nitro/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function excalidrawSsrPlugin(): Plugin {
  const ssrStubPath = path.resolve(__dirname, 'src/features/scratchpad/components/excalidraw.ssr.tsx')
  return {
    name: 'excalidraw-ssr-stub',
    enforce: 'pre',
    resolveId(id, _importer, options) {
      const isSsr = Boolean(options?.ssr || (this as any).environment?.name === 'ssr' || (this as any).environment?.name === 'nitro')
      if (isSsr) {
        if (id === '@excalidraw/excalidraw' || id.startsWith('@excalidraw/excalidraw/')) {
          if (id.endsWith('.css')) {
            return '\0empty-excalidraw.css'
          }
          return ssrStubPath
        }
      }
      return null
    },
    load(id) {
      if (id === '\0empty-excalidraw.css') {
        return '/* empty */'
      }
      return null
    },
  }
}

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    process.env.NODE_ENV = 'production'
  }

  return {
    envDir: path.resolve(__dirname, '../..'),
    resolve: { tsconfigPaths: true },
    define: {
      'process.env.IS_PREACT': JSON.stringify('false'),
    },
    plugins: [
      excalidrawSsrPlugin(),
      mode === 'development' ? devtools() : null,
      tailwindcss(),
      tanstackStart(),
      nitro(),
      viteReact(),
    ].filter(Boolean),
  }
})

