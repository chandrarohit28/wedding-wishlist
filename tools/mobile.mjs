import { build } from 'vite'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
// Bundle the same screens, fonts and Three.js viewer for offline startup.
const output = await build({
  publicDir: false,
  build: {
    write: false, assetsInlineLimit: Infinity, cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { input: 'src/main.tsx', output: { codeSplitting: false, format: 'esm' } },
  },
})
const script = output.output.find(file => file.type === 'chunk').code
const styles = output.output.find(file => file.fileName.endsWith('.css')).source
const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
  styles + '</style><div id="root"></div><script type="module">' + script.replace(/<\/script/gi, '<\\/script') + '</script>'
await writeFile('mobile/planner.json', JSON.stringify({html}))
