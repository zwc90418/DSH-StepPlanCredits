import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assertEndpoint, normalizeUsage, peakStatus } from '../lib/core.js'

const fixture = JSON.parse(readFileSync(new URL('./fixtures/usage.json', import.meta.url), 'utf8'))

test('normalizes the real official response without losing Credit precision', () => {
  const result = normalizeUsage(fixture)
  assert.equal(result.schemaVersion, 1)
  assert.equal(result.plan.name, 'Token-Pro-月付-官方原价')
  assert.equal(result.plan.state, 'known')
  assert.equal(result.quota.total, '8000000000')
  assert.equal(result.quota.remaining, '7973602906')
  assert.equal(result.quota.used, '26397094')
  assert.equal(result.quota.usedPercent, 0.3299)
  assert.equal(result.quota.resetAt, null)
  assert.equal(result.quota.expiresAt, new Date(1799002818000).toISOString())
  assert.equal(result.observedAt, new Date(1796414775918).toISOString())
})

test('sums subscription and add-on buckets as decimal strings', () => {
  const payload = structuredClone(fixture)
  payload.quota.credit_buckets.push({ type: 'addon', total: '9007199254740993', remaining: '9007199254740992', resets_at_ms: 1800000000000 })
  const result = normalizeUsage(payload)
  assert.equal(result.quota.total, '9007207254740993')
  assert.equal(result.quota.remaining, '9007207228343898')
  assert.equal(result.quota.used, '26397095')
  assert.equal(result.quota.bucketCount, 2)
  assert.equal(result.quota.resetAt, new Date(1800000000000).toISOString())
})

test('handles empty quota buckets', () => {
  const payload = structuredClone(fixture)
  payload.quota.credit_buckets = []
  const result = normalizeUsage(payload)
  assert.equal(result.quota.total, '0')
  assert.equal(result.quota.remaining, '0')
  assert.equal(result.quota.usedPercent, 0)
})

test('rejects malformed, lossy, or unsupported responses', () => {
  assert.throws(() => normalizeUsage(null), /JSON object/)
  assert.throws(() => normalizeUsage({ ...fixture, schema_version: 2 }), /unsupported schema_version/)
  const numeric = structuredClone(fixture)
  numeric.quota.credit_buckets[0].total = 8000000000
  assert.throws(() => normalizeUsage(numeric), /decimal string/)
  const excessive = structuredClone(fixture)
  excessive.quota.credit_buckets[0].remaining = '8000000001'
  assert.throws(() => normalizeUsage(excessive), /cannot exceed/)
})

test('allows HTTPS and loopback HTTP test endpoints only', () => {
  assert.equal(assertEndpoint('https://api.stepfun.com/step_plan/v1/usage'), 'https://api.stepfun.com/step_plan/v1/usage')
  assert.equal(assertEndpoint('http://127.0.0.1:1234/usage'), 'http://127.0.0.1:1234/usage')
  assert.throws(() => assertEndpoint('http://example.com/usage'), /HTTPS/)
  assert.throws(() => assertEndpoint('https://user:pass@example.com/usage'), /credentials/)
})

test('uses Beijing peak boundaries rather than the host timezone', () => {
  const cases = [
    ['2026-12-04T00:59:59Z', 1], // 08:59:59
    ['2026-12-04T01:00:00Z', 2], // 09:00
    ['2026-12-04T03:59:59Z', 2], // 11:59:59
    ['2026-12-04T04:00:00Z', 1], // 12:00
    ['2026-12-04T05:59:59Z', 1], // 13:59:59
    ['2026-12-04T06:00:00Z', 2], // 14:00
    ['2026-12-04T09:59:59Z', 2], // 17:59:59
    ['2026-12-04T10:00:00Z', 1], // 18:00
  ]
  for (const [iso, multiplier] of cases) assert.equal(peakStatus(new Date(iso)).multiplier, multiplier, iso)
})

test('excludes weekends, statutory holidays, and includes adjusted workdays', () => {
  assert.equal(peakStatus(new Date('2026-12-05T06:00:00Z')).multiplier, 1) // Saturday
  assert.equal(peakStatus(new Date('2026-12-06T06:00:00Z')).multiplier, 1) // Sunday
  assert.equal(peakStatus(new Date('2026-10-01T06:00:00Z')).multiplier, 1) // National Day
  assert.equal(peakStatus(new Date('2026-02-17T06:00:00Z')).multiplier, 1) // Spring Festival
  assert.equal(peakStatus(new Date('2026-10-10T06:00:00Z')).multiplier, 2) // Adjusted Saturday
  assert.equal(peakStatus(new Date('2026-01-04T06:00:00Z')).multiplier, 2) // Adjusted Sunday
})

test('supports future calendar overrides and reports estimated years', () => {
  const estimated = peakStatus(new Date('2027-12-03T06:00:00Z'))
  assert.equal(estimated.calendarCovered, false)
  assert.equal(estimated.multiplier, 2)
  const custom = peakStatus(new Date('2027-12-03T06:00:00Z'), { extraHolidays: ['2027-12-03'] })
  assert.equal(custom.calendarCovered, true)
  assert.equal(custom.multiplier, 1)
  const workday = peakStatus(new Date('2027-12-04T06:00:00Z'), { extraWorkdays: ['2027-12-04'] })
  assert.equal(workday.multiplier, 2)
})
