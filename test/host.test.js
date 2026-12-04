import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { apply, inject } from '../index.js'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/usage.json', import.meta.url), 'utf8'))

test('Host apply registers authenticated HTTP operations with a shared read-only lifecycle', async () => {
  assert.deepEqual(Array.from(inject), ['connection', 'credentials'])
  const originalFetch = globalThis.fetch
  let calls = 0
  const authorizations = []
  globalThis.fetch = async (_url, init) => { calls += 1; authorizations.push(init.headers.Authorization); return new Response(JSON.stringify(fixture), { status: 200 }) }
  const storedKeys = new Map()
  const effects = []
  let httpRoute
  let service
  const ctx = {
    effect(callback) {
      const cleanup = callback()
      effects.push(typeof cleanup === 'function' ? cleanup : () => {})
      return cleanup
    },
    provide(name, value) {
      assert.equal(name, 'stepPlanCredits')
      service = value
      return () => {}
    },
    credentials: {
      async readRecord(key) { const value = storedKeys.get(key); return value ? { kind: 'api-key', key: value } : undefined },
      async describeRecord(key) { return { configured: storedKeys.has(key), writable: true } },
      async modifyRecord(key, mutate) { storedKeys.set(key, (await mutate()).key) },
      async deleteRecord(key) { storedKeys.delete(key) },
    },
    connection: {
      fetch: {
        register(route) { httpRoute = route; return async () => {} },
      },
    },
  }
  const callRoute = (operation, payload) => httpRoute.fetch(new Request(
    `http://localhost/api/stepplan-credits${operation ? `?op=${operation}` : ''}`,
    {
      method: operation ? 'POST' : 'GET',
      headers: payload ? { 'content-type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    },
  ))
  try {
    apply(ctx, { apiKey: 'test-key', pollIntervalSec: 60 })
    assert.equal(httpRoute.path, '/api/stepplan-credits')
    assert.deepEqual(Array.from(httpRoute.methods), ['GET', 'POST'])
    for (let attempt = 0; attempt < 20 && service.get().status !== 'ok'; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 5))
    }
    assert.equal(service.get().status, 'ok')
    assert.equal(calls, 1)
    const read = await callRoute('get')
    assert.equal(read.status, 200)
    assert.equal((await read.json()).data.quota.total, '8000000000')
    assert.equal(calls, 1, 'HTTP get must not fetch upstream')
    const refreshed = await callRoute('refresh')
    assert.equal(refreshed.status, 200)
    assert.equal((await refreshed.json()).status, 'ok')
    assert.equal(calls, 2)
    const unknown = await callRoute('delete')
    assert.equal(unknown.status, 400)
    assert.equal((await unknown.json()).error, 'bad-request')
    const invalidSave = await callRoute('saveKey', { apiKey: '' })
    assert.equal(invalidSave.status, 400)
    const saved = await callRoute('saveKey', { apiKey: 'saved-test-key' })
    assert.equal(saved.status, 200)
    const savedBody = await saved.json()
    assert.equal(savedBody.configured, true)
    assert.equal(authorizations.at(-1), 'Bearer saved-test-key')
    const settings = await callRoute('settings')
    assert.equal(settings.status, 200)
    const settingsBody = await settings.json()
    assert.equal(settingsBody.configured, true)
    assert.equal(settingsBody.source, 'credentials')
    assert.equal(savedBody.keySource, 'credentials')
    const cleared = await callRoute('clearKey')
    assert.equal(cleared.status, 200)
    assert.equal(authorizations.at(-1), 'Bearer test-key')
  } finally {
    for (const cleanup of effects.reverse()) await cleanup()
    globalThis.fetch = originalFetch
  }
})
