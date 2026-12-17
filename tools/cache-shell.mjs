import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

// Generate a new service worker whenever any part of the production shell changes.
const paths = ['/index.html', '/manifest.webmanifest', '/estate.svg',
  ...['assets', 'icons'].flatMap(dir => readdirSync('dist/' + dir).map(file => '/' + dir + '/' + file))]
const worker = readFileSync('public/sw.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const path of paths) hash.update(path).update(readFileSync('dist' + path))
writeFileSync('dist/sw.js', worker.replace('__VERSION__', hash.digest('hex').slice(0, 16))
  .replace('/* ASSETS */', JSON.stringify(paths).slice(1, -1)))
