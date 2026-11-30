/* The code the app splits off and loads on demand (the photo and video ingest, the QR reader, the
 * local Coach) was cached only once the page had needed it with a network. The first photo added
 * offline after an update had no ingest to run. The build now lists those chunks into sw.js and
 * the install fetches them, best effort, leaving the big language packs to load as they always did. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { lazyAssets, stampSw } from '../../scripts/sw-stamp.mjs'

const source = readFileSync(fileURLToPath(new URL('../../public/sw.js', import.meta.url)), 'utf8')
const shell = '<html><head><script src="./assets/index-new.js"></script></head></html>'

function install(sw, fetchImpl) {
  const { listeners, caches } = loadWorker(sw, fetchImpl)
  let done
  listeners.install({ waitUntil: p => { done = p } })
  return done.then(() => [...caches.values()][0])
}

function loadWorker(sw, fetchImpl, tabs = []) {
  const listeners = {}
  const caches = new Map()
  const open = async name => {
    if (!caches.has(name)) caches.set(name, new Map())
    const entries = caches.get(name)
    return {
      put: async (key, value) => entries.set(String(key), value),
      add: async () => {},
      addAll: async () => {},
      match: async key => entries.get(String(key)),
      keys: async () => [...entries.keys()],
      delete: async key => entries.delete(String(key)),
    }
  }
  const context = {
    self: {
      addEventListener: (t, f) => { listeners[t] = f },
      skipWaiting: () => {},
      clients: { claim: async () => {}, matchAll: async () => tabs },
      registration: { scope: 'https://gym.example/' },
    },
    caches: { open, keys: async () => [...caches.keys()], delete: async n => caches.delete(n), match: async () => undefined },
    fetch: fetchImpl, location: { origin: 'https://gym.example', href: 'https://gym.example/sw.js' }, URL, setTimeout, clearTimeout, console, Response,
  }
  vm.runInNewContext(sw, context)
  return { listeners, caches }
}

const ok = body => ({ ok: true, status: 200, redirected: false, text: async () => body })

describe('the worker keeps the on-demand code too', () => {
  it('fetches every listed chunk at install', async () => {
    const sw = stampSw(source, { stamp: 'abc', lazy: ['./assets/index-new.js', './assets/media-ingest-x.js', './assets/jsQR-y.js'] })
    const asked = []
    const cache = await install(sw, async u => { asked.push(String(u)); return String(u) === 'index.html' ? ok(shell) : ok('') })
    expect(asked.filter(u => u === './assets/index-new.js')).toHaveLength(1)
    expect([...cache.keys()]).toEqual(expect.arrayContaining(['./assets/media-ingest-x.js', './assets/jsQR-y.js', 'index.html']))
  })

  it('a chunk that will not come is no reason to fail the install', async () => {
    const sw = stampSw(source, { stamp: 'abc', lazy: ['./assets/media-ingest-x.js', './assets/gone.js'] })
    const cache = await install(sw, async u => {
      if (String(u) === 'index.html') return ok(shell)
      if (String(u).includes('gone')) throw new TypeError('network down')
      if (String(u).includes('media-ingest')) return { ok: true, status: 200, redirected: true }
      return ok('')
    })
    expect([...cache.keys()]).toContain('index.html')
    expect([...cache.keys()]).not.toContain('./assets/media-ingest-x.js')   // a login page is not the ingest
  })

  it('an unstamped worker (dev, tests) has nothing extra to fetch', async () => {
    const asked = []
    await install(source, async u => { asked.push(String(u)); return String(u) === 'index.html' ? ok(shell) : ok('') })
    expect(asked).toEqual(['index.html', './assets/index-new.js'])
  })

  it('installs the Studio shell at its canonical URL on a static host', async () => {
    const worker = source.replace("'__STUDIO_ASSETS__'", JSON.stringify(JSON.stringify(['./studio/program.json'])))
    const asked = []
    const cache = await install(worker, async u => {
      asked.push(String(u))
      return u === 'index.html' ? { ok: true, redirected: true } : ok(u === './' ? shell : '')
    })
    expect(asked).toEqual(['./', './assets/index-new.js'])
    expect(await cache.get('index.html').text()).toBe(shell)
  })

  it('reopens stale Studio documents once and leaves workout and legacy tabs alone', async () => {
    const base = 'https://gym.example/'
    const moved = []
    const tabs = ['#profile', '#/plan/cycles', '#session', '#/workout', 'legacy/#profile'].map(path => ({
      url: base + path, navigate: async url => { moved.push(url) },
    }))
    const worker = stampSw(source, { stamp: 'test' }).replace("'__STUDIO_ASSETS__'", JSON.stringify(JSON.stringify(['./studio/program.json'])))
    const { listeners, caches } = loadWorker(worker, async u => ok(u === './' ? shell : ''), tabs)
    const previous = new Map([[base, 'old document'], [base + 'program.js', 'old asset']])
    const archive = new Map([[base + 'legacy/', 'archived document']])
    caches.set('training-studio-shell-original', previous)
    caches.set('training-studio-legacy-shell-archive', archive)
    const fire = type => new Promise(resolve => listeners[type]({ waitUntil: resolve }))
    await fire('install')
    await fire('activate')
    await fire('activate')
    expect(moved).toEqual([base + '?bodybeast-upgrade=1#/locker', base + '?bodybeast-upgrade=1#/plan/cycles'])
    expect([...previous]).toEqual([[base + 'program.js', 'old asset']])
    expect([...archive]).toEqual([[base + 'legacy/', 'archived document']])
  })

  it('keeps the previous Studio assets for a tab still finishing a workout', async () => {
    const worker = stampSw(source, { stamp: 'test' }).replace("'__STUDIO_ASSETS__'", JSON.stringify(JSON.stringify(['./studio/program.json'])))
      .replace('opengym-rt-', 'training-studio-gym-')
    const { listeners, caches } = loadWorker(worker, async u => ok(u === './' ? shell : ''))
    caches.set('training-studio-gym-older', new Map())
    caches.set('training-studio-gym-previous', new Map())
    caches.set('training-studio-legacy-shell-archive', new Map())
    const fire = type => new Promise(resolve => listeners[type]({ waitUntil: resolve }))
    await fire('install')
    await fire('activate')
    expect([...caches.keys()]).toEqual([
      'training-studio-gym-previous',
      'training-studio-legacy-shell-archive',
      'training-studio-gym-test',
    ])
  })

  it('the build lists code and styles, not the language packs (but the English steps)', () => {
    const chunk = (...moduleIds) => ({ type: 'chunk', moduleIds })
    const bundle = {
      'assets/index-a.js': chunk('/app/frontend/src/main.jsx'),
      'assets/media-ingest-b.js': chunk('/app/frontend/src/lib/media-ingest.js'),
      'assets/de-c.js': chunk('/app/frontend/src/locales/de.js'),
      'assets/de-d.js': chunk('/app/frontend/src/instr/de.js'),
      'assets/ru-e.js': chunk('/app/frontend/src/exercise-names/ru.js'),
      'assets/index-f.css': { type: 'asset' },
      'icon-512.png': { type: 'asset' },
      // the English steps and descriptions every language falls back to: offline as well
      'assets/en-g.js': chunk('/app/frontend/src/instr/en.js'),
      'assets/en-h.js': chunk('/app/frontend/src/exercise-desc/en.js'),
      'assets/de-i.js': chunk('/app/frontend/src/exercise-desc/de.js'),
    }
    expect(lazyAssets(bundle)).toEqual(['./assets/de-i.js', './assets/en-g.js', './assets/en-h.js', './assets/index-a.js', './assets/index-f.css', './assets/media-ingest-b.js'])
  })

  it('the build stamps the worker with both', () => {
    const vite = readFileSync(fileURLToPath(new URL('../../vite.config.js', import.meta.url)), 'utf8')
    expect(vite).toMatch(/generateBundle\(_, bundle\) \{ lazy = lazyAssets\(bundle\) \}/)
    expect(vite).toMatch(/stampSw\(readFileSync\(sw, 'utf8'\), \{ stamp, lazy \}\)/)
    const sw = stampSw(source, { stamp: 'abc', lazy: ["./assets/it's.js"] })
    expect(sw).toContain("const CACHE = 'opengym-rt-abc'")
    expect(sw).not.toContain('__LAZY__')
  })
})
