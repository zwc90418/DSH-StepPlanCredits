import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

test('client factory registers the localized sidebar footer card without Host imports', () => {
  let registration
  let injected
  const context = {
    window: {
      __ModuleLoader__: {
        load(value) { registration = value },
      },
    },
    require(spec) {
      assert.equal(spec, 'react')
      return { createElement() {} }
    },
  }
  vm.runInNewContext(source, context, { filename: 'client.js' })
  assert.equal(registration.id, 'dsh-stepplan-credits')
  const plugin = registration.factory(context.require)
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'layout'])
  let dictionary
  const ctx = {
    effect(callback) { return callback() },
    locale: {
      register(_ns, value) { dictionary = value; return () => {} },
      bind() { return key => dictionary.en[key] ?? key },
    },
    slots: {
      inject(name, callback) {
        assert.equal(name, 'sidebar.footer.action')
        injected = callback()
      },
      register(options) {
        assert.equal(options.name, 'sidebar.footer.action')
        assert.equal(options.id, 'dsh-stepplan-credits')
        assert.equal(options.locale, 'stepplanCredits')
        assert.equal(options.order, 10)
        assert.equal(options.label(), 'Step Plan credits')
        return () => {}
      },
    },
  }
  plugin.apply(ctx)
  assert.equal(typeof injected, 'function')
  assert.equal(dictionary.en['peak.2x'], 'Current 2x deduction')
  assert.equal(dictionary.zh['peak.2x'], '当前 2x 扣减')
  assert.equal(dictionary.en['error.missing_key'].includes('STEP_API_KEY'), true)
  assert.equal(dictionary.zh['error.unauthorized'].includes('401'), true)
})

test('browser bundle never calls the official API or embeds credentials', () => {
  assert.equal(source.includes('api.stepfun.com'), false)
  assert.equal(/Authorization\s*:/.test(source), false)
  assert.equal(source.includes('api/stepplan-credits?op='), true)
  assert.equal(source.includes("method: operation === 'get' ? 'GET' : 'POST'"), true)
  assert.equal(source.includes('REFRESH_COOLDOWN_MS = 5000'), true)
  assert.equal(source.includes("viewBox: '0 0 36 36'"), true)
  assert.equal(source.includes("div:has(> [data-slot='sidebar.footer.action'])"), true)
  assert.equal(source.includes("'action.minimize'"), true)
  assert.equal(source.includes("'saveKey'"), true)
  assert.equal(source.includes('manualPending.current'), true)
  assert.equal(source.includes('const data = snapshot?.data ?? snapshot'), true)
  assert.equal(source.includes('const quota = data?.quota ?? null'), true)
})
