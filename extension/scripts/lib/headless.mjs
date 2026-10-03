import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'vite'

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const chromePath =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

export async function bundleEntry(entry, name) {
  const outDir = path.join(repoRoot, 'node_modules/.cache', `bui-${name}`)
  await build({
    configFile: false,
    logLevel: 'warn',
    root: repoRoot,
    resolve: { alias: { '@': path.join(repoRoot, 'src') } },
    build: {
      outDir,
      emptyOutDir: true,
      minify: false,
      lib: {
        entry: path.join(repoRoot, entry),
        formats: ['iife'],
        name: `Bui_${name.replace(/\W/g, '_')}`,
        fileName: () => `${name}.js`,
      },
    },
  })
  return path.join(outDir, `${name}.js`)
}
