import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import { crx } from '@crxjs/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import manifest from './manifest.config'

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss(), crx({ manifest })],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: {
      port: 5173,
    },
  },
  build: {
    // Kept separate from the `build` output so `pnpm dev` and `pnpm build`
    // can run without one clobbering the other's unpacked extension folder.
    outDir: command === 'serve' ? 'dist-dev' : 'dist',
  },
}))
