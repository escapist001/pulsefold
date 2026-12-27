import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'

// Эта функция попадёт целиком в dist/sw.js. В ней нет зависимостей от Node.
function offline({ revision, shell, textures }) {
  const scope = self.registration.scope
  const prefix = 'pulsefold:' + scope + ':'
  const cacheName = prefix + revision
  const url = (path) => new URL(path, scope).href
  const files = new Set(shell.map(url))
  const optional = new Map(textures.map((path) => [url(path), url(path.replace(/-4k\./i, '.'))]))
  const home = url('index.html')

  self.addEventListener('install', (event) => {
    // Браузер активирует новую копию лишь после закрытия старых вкладок.
    // При сбое addAll старая версия со всеми её чанками остаётся рабочей.
    event.waitUntil(
      caches
        .open(cacheName)
        .then((cache) => cache.addAll(Array.from(files, (file) => new Request(file, { cache: 'reload' })))),
    )
  })

  self.addEventListener('activate', (event) => {
    // На github.io несколько проектов делят CacheStorage одного владельца.
    event.waitUntil(
      (async () => {
        const owned = (key) => key.startsWith(prefix) && /^[a-f0-9]{64}$/.test(key.slice(prefix.length))
        const names = await caches.keys()
        await Promise.all(
          names.filter((key) => key !== cacheName && owned(key)).map((key) => caches.delete(key)),
        )
        await self.clients.claim()
      })(),
    )
  })

  async function serve(file) {
    const cache = await caches.open(cacheName).catch(() => null)
    const cached = await cache?.match(file)
    if (cached) return cached

    // Карты высокого разрешения нужны лишь на части устройств. При первом
    // запуске без сети подставляем уже установленную копию меньшего размера.
    const fallback = optional.get(file)
    if (!fallback) return fetch(file)
    const response = await fetch(file).catch(() => null)
    if (response?.ok && !response.redirected) {
      // Даже при заполненном хранилище загруженная текстура доступна в этой сессии.
      await cache?.put(file, response.clone()).catch(() => {})
      return response
    }
    return (await cache?.match(fallback)) ?? response ?? Response.error()
  }

  self.addEventListener('fetch', (event) => {
    const request = event.request
    if (request.method !== 'GET' || request.headers.has('range')) return
    const target = new URL(request.url)
    if (request.mode === 'navigate') {
      target.search = ''
      target.hash = ''
      if (target.href !== scope && target.href !== home) return
      event.respondWith(serve(home))
    } else if (files.has(target.href) || optional.has(target.href)) {
      event.respondWith(serve(target.href))
    }
  })
}

const dir = resolve('dist')
const files = (await readdir(dir, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .filter((file) => !['sw.js', 'preview.jpg'].includes(file) && !/(^|\/)\.|\.map$/.test(file))
  .filter((file) => !/\.(woff2?|ttf|otf)$/i.test(file) || /-(latin|cyrillic)-(wght|\d+)-/.test(file))
  .sort()

if (!files.includes('index.html')) throw new Error('Missing dist/index.html. Run vite build first.')

const body = offline.toString().replaceAll('\r\n', '\n')
const hash = createHash('sha256').update(body)
const shell = []
const textures = []
for (const file of files) {
  const content = await readFile(join(dir, file))
  const path = file.split('/').map(encodeURIComponent).join('/')
  const list = /-4k\./i.test(file) ? textures : shell
  list.push(path)
  hash.update(JSON.stringify([path, content.length])).update(content)
}
hash.update(JSON.stringify([shell, textures]))
const manifest = { revision: hash.digest('hex'), shell, textures }
await writeFile(join(dir, 'sw.js'), `(${body})(${JSON.stringify(manifest, null, 2)})\n`)
