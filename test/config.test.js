import test from 'node:test'
import assert from 'node:assert/strict'
import { Config } from '../index.js'

test('configuration schema supplies documented defaults', () => {
  const config = Config({})
  assert.equal(config.apiKey, '')
  assert.equal(config.endpoint, 'https://api.stepfun.com/step_plan/v1/usage')
  assert.equal(config.pollIntervalSec, 60)
  assert.deepEqual(config.extraHolidays, [])
  assert.deepEqual(config.extraWorkdays, [])
})

test('configuration schema rejects unsafe endpoints and invalid intervals', () => {
  assert.throws(() => Config({ endpoint: 'http://example.com/usage' }), /HTTPS/)
  assert.throws(() => Config({ pollIntervalSec: 1 }))
  assert.throws(() => Config({ extraHolidays: ['2026/10/01'] }))
  assert.throws(() => Config({ extraHolidays: ['2026-02-31'] }), /invalid calendar date/)
  assert.equal(Config({ endpoint: 'http://127.0.0.1:1234/usage' }).endpoint, 'http://127.0.0.1:1234/usage')
})
