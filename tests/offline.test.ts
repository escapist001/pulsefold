import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { runInNewContext } from 'node:vm'

const assets = [
  'index.html',
  'mark.svg',
  'spun.webp',
  'spun-4k.webp',
  'preview.jpg',
  'assets/export.worker-s8.js',
  'assets/turntable-G9.js',
  'assets/index-J1.css',
  'assets/manrope-cyrillic-wght-normal-J0.woff2',
  'assets/manrope-latin-ext-wght-normal-T3.woff2',
  'assets/ibm-plex-mono-latin-500-normal-G7.woff2',
  'assets/index-Q5.js.map',
]

async function fixture(t: TestContext) {
  // У каждой проверки своя маленькая сборка. Рабочий dist никогда не меняется.
  const sandbox = resolve('temp')
  await mkdir(sandbox, { recursive: true })
  const root = await mkdtemp(join(sandbox, 'offline-'))
  t.after(async () => {
    assert.equal(dirname(root), sandbox)
    await rm(root, { recursive: true, force: true })
  })
  const dist = join(root, 'dist')
  await mkdir(join(dist, 'assets'), { recursive: true })
  for (const file of assets) await writeFile(join(dist, file), file)
  async function build() {
    execFileSync(process.execPath, [resolve('scripts/offline.mjs')], { cwd: root })
    return readFile(join(dist, 'sw.js'), 'utf8')
  }
  return { dist, build }
}

// Запускаем сгенерированный воркер без браузера. Все его запросы и записи
// в кэш остаются в памяти теста.
function runWorker(source: string, scope: string) {
  const handlers: Record<string, (event: unknown) => void> = {}
  const entries = new Map<string, Response>()
  const keys = new Set<string>()
  const requests: string[] = []
  let online = true
  let name = ''
  const cache = {
    async addAll(batch: Request[]) {
      if (!online) throw new Error('Offline')
      for (const request of batch) {
        assert.equal(request.cache, 'reload')
        entries.set(request.url, new Response(request.url))
      }
    },
    async match(url: string) {
      return entries.get(url)?.clone()
    },
    async put(url: string, response: Response) {
      entries.set(url, response)
    },
  }
  runInNewContext(source, {
    URL,
    Request,
    Response,
    self: {
      registration: { scope },
      clients: { async claim() {} },
      addEventListener(type: string, fn: (event: unknown) => void) {
        handlers[type] = fn
      },
    },
    caches: {
      async keys() {
        return Array.from(keys)
      },
      async delete(key: string) {
        return keys.delete(key)
      },
      async open(key: string) {
        name = key
        keys.add(key)
        return cache
      },
    },
    async fetch(url: string) {
      requests.push(url)
      if (!online) throw new Error('Offline')
      return new Response(url)
    },
  })

  async function lifecycle(type: 'install' | 'activate') {
    const promises: Promise<unknown>[] = []
    handlers[type]({
      waitUntil(task: Promise<unknown>) {
        promises.push(task)
      },
    })
    await Promise.all(promises)
  }
  function get(path: string, changes: Partial<Request> = {}) {
    let result: Promise<Response> | undefined
    handlers.fetch({
      request: {
        url: new URL(path, scope).href,
        mode: 'cors',
        method: 'GET',
        headers: new Headers(),
        ...changes,
      },
      respondWith(response: Promise<Response>) {
        result = response
      },
    })
    return result
  }

  return {
    lifecycle,
    get,
    entries,
    requests,
    keys,
    cacheName: () => name,
    disconnect: () => {
      online = false
    },
  }
}

test('repeated builds are stable, replacing public content changes the revision', async (t) => {
  const { dist, build } = await fixture(t)
  const original = await build()
  assert.equal(await build(), original)
  await writeFile(join(dist, 'spun.webp'), 'replacement')
  assert.notEqual(await build(), original)
})

test('offline navigation uses the exact scope, all chunks and only required fonts', async (t) => {
  const source = await (await fixture(t)).build()
  for (const scope of ['https://demo.test/', 'https://demo.test/apps/pulsefold/']) {
    const worker = runWorker(source, scope)
    await worker.lifecycle('install')
    worker.disconnect()
    const files = Array.from(worker.entries.keys(), (url) => url.slice(scope.length))
    assert.deepEqual(files, assets.filter((file) => !/4k|preview|latin-ext|\.map/.test(file)).sort())
    for (const path of ['./?ref=music#abc', 'index.html?x=1']) {
      const result = await worker.get(path, { mode: 'navigate' })
      assert.equal(await result?.text(), scope + 'index.html')
    }
    assert.equal(await (await worker.get('spun-4k.webp'))?.text(), scope + 'spun.webp')
    assert.equal(
      await (await worker.get('assets/export.worker-s8.js'))?.text(),
      scope + 'assets/export.worker-s8.js',
    )
    assert.equal(worker.get('another/page', { mode: 'navigate' }), undefined)
    assert.equal(worker.get('https://other.test/mark.svg'), undefined)
    assert.equal(worker.get('/other-app/mark.svg'), undefined)
    assert.equal(worker.get('mark.svg', { method: 'POST' }), undefined)
    assert.equal(worker.get('mark.svg', { headers: new Headers({ Range: 'bytes=0-8' }) }), undefined)
  }
})

test('4K textures are cached only after a successful explicit request', async (t) => {
  const source = await (await fixture(t)).build()
  const scope = 'https://demo.test/pulsefold/'
  const worker = runWorker(source, scope)
  await worker.lifecycle('install')
  assert.equal(worker.entries.has(scope + 'spun-4k.webp'), false)
  await worker.get('spun-4k.webp')
  worker.disconnect()
  assert.equal(await (await worker.get('spun-4k.webp'))?.text(), scope + 'spun-4k.webp')
  assert.deepEqual(worker.requests, [scope + 'spun-4k.webp'])
})

test('failed installs preserve old caches, activation only removes earlier releases in this scope', async (t) => {
  const { dist, build } = await fixture(t)
  const source = await build()
  const scope = 'https://demo.test/pulsefold/'
  const old = runWorker(source, scope)
  const sibling = runWorker(source, scope + 'nested/')
  await old.lifecycle('install')
  await sibling.lifecycle('install')
  await writeFile(join(dist, 'index.html'), 'update')
  const update = await build()
  const failed = runWorker(update, scope)
  failed.keys.add(old.cacheName())
  failed.disconnect()
  await assert.rejects(failed.lifecycle('install'), /Offline/)
  assert.ok(failed.keys.has(old.cacheName()))
  const next = runWorker(update, scope)
  for (const key of [old.cacheName(), sibling.cacheName(), 'portfolio-v1']) next.keys.add(key)
  await next.lifecycle('install')
  assert.notEqual(next.cacheName(), old.cacheName())
  assert.ok(next.keys.has(old.cacheName()))
  await next.lifecycle('activate')
  assert.deepEqual(next.keys, new Set([next.cacheName(), sibling.cacheName(), 'portfolio-v1']))
})
