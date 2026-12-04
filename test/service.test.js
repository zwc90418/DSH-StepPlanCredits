import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { UsageController } from '../lib/service.js'
import { handleRequest } from '../lib/http.js'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/usage.json', import.meta.url), 'utf8'))
const ok = () => new Response(JSON.stringify(fixture), { status: 200, headers: { 'content-type': 'application/json' } })
const executeFor = c => async operation => ({ ok: true, value: operation === 'get' ? c.view() : await c.refresh().then(() => c.view()) })

function controller(fetchImpl, config = {}, options = {}) {
  return new UsageController({ apiKey: 'test-key', pollIntervalSec: 60, ...config }, { env: {}, fetchImpl, ...options })
}

test('reports missing key without making a request', async () => {
  let calls = 0
  const c = controller(async () => { calls += 1; return ok() }, { apiKey: '' })
  const result = await c.refresh()
  assert.equal(result.status, 'missing_key')
  assert.equal(result.configured, false)
  assert.equal(calls, 0)
  await c.dispose()
})

test('reads STEP_API_KEY and prefers explicit apiKey', async () => {
  const seen = []
  const c = controller(async (_url, init) => { seen.push(init.headers.Authorization); return ok() }, { apiKey: '' }, { env: { STEP_API_KEY: 'env-key' } })
  assert.equal((await c.refresh()).status, 'ok')
  assert.deepEqual(seen, ['Bearer env-key'])
  const explicit = controller(async (_url, init) => { seen.push(init.headers.Authorization); return ok() }, { apiKey: 'config-key' }, { env: { STEP_API_KEY: 'env-key' } })
  await explicit.refresh()
  assert.deepEqual(seen, ['Bearer env-key', 'Bearer config-key'])
  await c.dispose(); await explicit.dispose()
})

test('a key resolved from DSH credentials takes precedence over config and environment', async () => {
  const seen = []
  const c = controller(async (_url, init) => { seen.push(init.headers.Authorization); return ok() }, { apiKey: 'config-key' }, {
    env: { STEP_API_KEY: 'env-key' },
    resolveKey: async () => 'stored-key',
  })
  await c.refresh()
  assert.deepEqual(seen, ['Bearer stored-key'])
  await c.dispose()
})

test('refreshAfterCurrent waits for an old key request and then uses the new key', async () => {
  let release
  const gate = new Promise(resolve => { release = resolve })
  let key = 'old-key'
  const seen = []
  const c = controller(async (_url, init) => {
    seen.push(init.headers.Authorization)
    if (seen.length === 1) await gate
    return ok()
  }, { apiKey: '' }, { resolveKey: async () => key })
  const oldRequest = c.refresh()
  key = 'new-key'
  const afterCurrent = c.refreshAfterCurrent()
  release()
  await oldRequest
  const result = await afterCurrent
  assert.equal(result.status, 'ok')
  assert.deepEqual(seen, ['Bearer old-key', 'Bearer new-key'])
  assert.equal(result.keySource, 'credentials')
  await c.dispose()
})

test('credential read failures become snapshots and polling retries', async () => {
  let attempts = 0
  const c = controller(async () => ok(), { apiKey: '' }, {
    resolveKey: async () => {
      attempts += 1
      if (attempts === 1) throw new Error('credential store unavailable')
      return 'recovered-key'
    },
  })
  const first = await c.refresh()
  assert.equal(first.status, 'credential_error')
  assert.equal(first.configured, false)
  const second = await c.refresh()
  assert.equal(second.status, 'ok')
  assert.equal(second.keySource, 'credentials')
  await c.dispose()
})

test('background polling continues after a transient credential read failure', async () => {
  let attempts = 0
  const c = controller(async () => ok(), { apiKey: '', pollIntervalSec: 0.01 }, {
    resolveKey: async () => {
      attempts += 1
      if (attempts === 1) throw new Error('temporary credential failure')
      return 'recovered-key'
    },
  })
  await c.start()
  assert.equal(c.snapshot().status, 'credential_error')
  await new Promise(resolve => setTimeout(resolve, 40))
  assert.equal(c.snapshot().status, 'ok')
  assert.ok(attempts >= 2)
  await c.dispose()
})

test('caches the latest successful snapshot and updates its timestamp', async () => {
  let now = new Date('2026-12-04T12:00:00Z')
  const c = controller(async () => ok(), {}, { now: () => now })
  const first = await c.refresh()
  assert.equal(first.status, 'ok')
  assert.equal(first.updatedAt, '2026-12-04T12:00:00.000Z')
  assert.equal(first.data.quota.remaining, '7973602906')
  now = new Date('2026-12-04T12:00:05Z')
  const second = await c.refresh()
  assert.equal(second.updatedAt, '2026-12-04T12:00:05.000Z')
  await c.dispose()
})

test('maps 401 and 429 to clear statuses', async () => {
  for (const [status, expected] of [[401, 'unauthorized'], [429, 'rate_limited'], [500, 'http_error']]) {
    const c = controller(async () => new Response('{}', { status }))
    const result = await c.refresh()
    assert.equal(result.status, expected)
    assert.ok(result.message.length > 0)
    await c.dispose()
  }
})

test('keeps last good data and marks it stale after a network failure', async () => {
  let fail = false
  const c = controller(async () => {
    if (fail) throw new TypeError('fetch failed')
    return ok()
  })
  await c.refresh()
  fail = true
  const result = await c.refresh()
  assert.equal(result.status, 'network_error')
  assert.equal(result.stale, true)
  assert.equal(result.data.quota.total, '8000000000')
  assert.ok(result.updatedAt)
  await c.dispose()
})

test('maps a timeout to timeout status and aborts the request', async () => {
  let aborted = false
  const c = controller((_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => {
      aborted = true
      reject(new DOMException('Aborted', 'AbortError'))
    })
  }), {}, { requestTimeoutMs: 5 })
  const result = await c.refresh()
  assert.equal(result.status, 'timeout')
  assert.equal(aborted, true)
  await c.dispose()
})

test('rejects invalid JSON without throwing from refresh', async () => {
  const c = controller(async () => new Response('not json', { status: 200 }))
  const result = await c.refresh()
  assert.equal(result.status, 'invalid_response')
  await c.dispose()
})

test('classifies malformed schema timestamps as invalid responses', async () => {
  const payload = structuredClone(fixture)
  payload.plan.subscription.expires_at_ms = 'not-a-timestamp'
  const c = controller(async () => new Response(JSON.stringify(payload), { status: 200 }))
  const result = await c.refresh()
  assert.equal(result.status, 'invalid_response')
  await c.dispose()
})

test('preserves the actual 403 status in the authentication diagnostic', async () => {
  const c = controller(async () => new Response('{}', { status: 403 }))
  const result = await c.refresh()
  assert.equal(result.status, 'unauthorized')
  assert.match(result.message, /HTTP 403/)
  await c.dispose()
})

test('rejects out-of-range numeric timestamps', async () => {
  const payload = structuredClone(fixture)
  payload.observed_at_ms = 1e100
  const c = controller(async () => new Response(JSON.stringify(payload), { status: 200 }))
  const result = await c.refresh()
  assert.equal(result.status, 'invalid_response')
  assert.match(result.message, /timestamp range/)
  await c.dispose()
})

test('cancels non-2xx response bodies', async () => {
  let cancelled = false
  const body = new ReadableStream({ cancel() { cancelled = true } })
  const c = controller(async () => new Response(body, { status: 500 }))
  const result = await c.refresh()
  assert.equal(result.status, 'http_error')
  assert.equal(cancelled, true)
  await c.dispose()
})

test('cancels declared-oversize response bodies', async () => {
  let cancelled = false
  const body = new ReadableStream({ cancel() { cancelled = true } })
  const c = controller(async () => new Response(body, { status: 200, headers: { 'content-length': String(1024 * 1024 + 1) } }))
  const result = await c.refresh()
  assert.equal(result.status, 'invalid_response')
  assert.equal(cancelled, true)
  await c.dispose()
})

test('bounds upstream response size before parsing', async () => {
  const c = controller(async () => new Response(JSON.stringify({ padding: 'x'.repeat(1024 * 1024 + 1) }), { status: 200 }))
  const result = await c.refresh()
  assert.equal(result.status, 'invalid_response')
  assert.match(result.message, /1 MiB/)
  await c.dispose()
})

test('GET reads the cache without another upstream request', async () => {
  let calls = 0
  const c = controller(async () => { calls += 1; return ok() })
  await c.refresh()
  const response = await handleRequest(new Request('http://localhost/api/stepplan-credits'), executeFor(c))
  assert.equal(response.status, 200)
  assert.equal(calls, 1)
  assert.equal((await response.json()).schemaVersion, 1)
  await c.dispose()
})

test('disposal aborts an in-flight request and prevents later refreshes', async () => {
  let signal
  const c = controller((_url, init) => new Promise((_resolve, reject) => {
    signal = init.signal
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
  }))
  const pending = c.refresh()
  await new Promise(resolve => setImmediate(resolve))
  await c.dispose()
  assert.equal(signal.aborted, true)
  assert.equal((await pending).status, 'timeout')
  assert.equal((await c.refresh()).status, 'timeout')
})

test('deduplicates concurrent refreshes', async () => {
  let calls = 0
  let release
  const gate = new Promise(resolve => { release = resolve })
  const c = controller(async () => { calls += 1; await gate; return ok() })
  const first = c.refresh()
  const second = c.refresh()
  release()
  const [a, b] = await Promise.all([first, second])
  assert.equal(calls, 1)
  assert.equal(a.status, 'ok')
  assert.equal(b.status, 'ok')
  await c.dispose()
})

test('background polling refreshes again and stops on disposal', async () => {
  let calls = 0
  const c = controller(async () => { calls += 1; return ok() }, { pollIntervalSec: 0.01 })
  await c.start()
  assert.equal(calls, 1)
  await new Promise(resolve => setTimeout(resolve, 40))
  assert.ok(calls >= 2)
  await c.dispose()
  const afterDispose = calls
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(calls, afterDispose)
})

test('authenticated route exposes GET and manual POST only', async () => {
  const c = controller(async () => ok())
  await c.refresh()
  const get = await handleRequest(new Request('http://localhost/api/stepplan-credits'), executeFor(c))
  assert.equal(get.status, 200)
  assert.match(get.headers.get('cache-control'), /no-store/)
  const post = await handleRequest(new Request('http://localhost/api/stepplan-credits', { method: 'POST' }), executeFor(c))
  assert.equal(post.status, 200)
  const put = await handleRequest(new Request('http://localhost/api/stepplan-credits', { method: 'PUT' }), executeFor(c))
  assert.equal(put.status, 405)
  await c.dispose()
})

test('manual route returns 409 when no key is configured', async () => {
  const c = controller(async () => ok(), { apiKey: '' })
  const response = await handleRequest(new Request('http://localhost/api/stepplan-credits', { method: 'POST' }), executeFor(c))
  assert.equal(response.status, 409)
  assert.equal((await response.json()).status, 'missing_key')
  await c.dispose()
})
