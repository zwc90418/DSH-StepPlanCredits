import { HOLIDAY_CALENDAR } from './calendar.js'

export const DEFAULT_ENDPOINT = 'https://api.stepfun.com/step_plan/v1/usage'
export const DEFAULT_POLL_INTERVAL_SEC = 60
export const REQUEST_TIMEOUT_MS = 10_000
export const BEIJING_TIME_ZONE = 'Asia/Shanghai'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const DECIMAL_PATTERN = /^\d+$/

export function assertEndpoint(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error('endpoint must be an absolute HTTP(S) URL')
  }
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]'
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
    throw new Error('endpoint must use HTTPS (HTTP is allowed only for loopback test servers)')
  }
  if (url.username || url.password) throw new Error('endpoint must not contain credentials')
  return url.toString()
}

export function toIso(value) {
  if (value === null || value === undefined) return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}

function decimalString(value, field, { optional = false } = {}) {
  if (optional && (value === null || value === undefined)) return null
  if (typeof value !== 'string' || !DECIMAL_PATTERN.test(value)) {
    throw new Error(`${field} must be a non-negative decimal string`)
  }
  if (value.length > 100) throw new Error(`${field} exceeds the 100-digit safety limit`)
  return value
}

function optionalIso(value, field) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${field} must be a Unix millisecond timestamp`)
  const iso = toIso(value)
  if (iso === null) throw new Error(`${field} is outside the supported timestamp range`)
  return iso
}

/** Convert the official schema-v1 response without losing Credit precision. */
export function normalizeUsage(payload) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('response must be a JSON object')
  if (payload.schema_version !== 1) throw new Error(`unsupported schema_version: ${String(payload.schema_version)}`)
  const plan = payload.plan
  const quota = payload.quota
  if (plan === null || typeof plan !== 'object' || Array.isArray(plan)) throw new Error('response.plan is missing')
  if (quota === null || typeof quota !== 'object' || Array.isArray(quota)) throw new Error('response.quota is missing')
  if (!Array.isArray(quota.credit_buckets)) throw new Error('response.quota.credit_buckets must be an array')

  let total = 0n
  let remaining = 0n
  let counted = 0
  let resetAt = null
  let expiresAt = optionalIso(plan.subscription?.expires_at_ms, 'plan.subscription.expires_at_ms')
  for (const [index, bucket] of quota.credit_buckets.entries()) {
    if (bucket === null || typeof bucket !== 'object' || Array.isArray(bucket)) throw new Error(`credit_buckets[${index}] must be an object`)
    const bucketTotal = decimalString(bucket.total, `credit_buckets[${index}].total`)
    const bucketRemaining = decimalString(bucket.remaining, `credit_buckets[${index}].remaining`)
    total += BigInt(bucketTotal)
    remaining += BigInt(bucketRemaining)
    if (remaining > total) throw new Error('remaining Credits cannot exceed total Credits')
    expiresAt ??= optionalIso(bucket.expires_at_ms, `credit_buckets[${index}].expires_at_ms`)
    const bucketReset = optionalIso(bucket.resets_at_ms, `credit_buckets[${index}].resets_at_ms`)
    if (bucketReset && (!resetAt || Date.parse(bucketReset) < Date.parse(resetAt))) resetAt = bucketReset
    counted += 1
  }
  if (counted === 0) {
    total = 0n
    remaining = 0n
  }
  const used = total > remaining ? total - remaining : 0n
  const usedPercent = total === 0n ? 0 : Number((used * 1_000_000n) / total) / 10_000
  const observedAt = optionalIso(payload.observed_at_ms, 'observed_at_ms')

  return {
    schemaVersion: 1,
    observedAt,
    plan: {
      name: typeof plan.name === 'string' ? plan.name : null,
      state: typeof plan.state === 'string' ? plan.state : 'unknown',
      family: typeof plan.family === 'string' ? plan.family : null,
      expiresAt,
    },
    quota: {
      total: total.toString(),
      remaining: remaining.toString(),
      used: used.toString(),
      usedPercent,
      resetAt,
      expiresAt,
      allowed: quota.allowed === true,
      reason: typeof quota.reason === 'string' ? quota.reason : null,
      bucketCount: counted,
    },
  }
}

export function beijingParts(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BEIJING_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(date)
  const get = type => parts.find(part => part.type === type)?.value
  const weekdays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    year: Number(get('year')),
    minute: Number(get('hour')) * 60 + Number(get('minute')),
    weekday: weekdays[get('weekday')],
  }
}

/** Peak = Mon–Fri 09:00–12:00 or 14:00–18:00 Beijing time, excluding statutory holidays. */
export function peakStatus(date = new Date(), config = {}) {
  const { date: dateKey, year, minute, weekday } = beijingParts(date)
  const annual = HOLIDAY_CALENDAR[year]
  const extraHolidays = new Set(config.extraHolidays ?? [])
  const extraWorkdays = new Set(config.extraWorkdays ?? [])
  let isWorkday = weekday >= 1 && weekday <= 5
  let holidayName
  let calendarCovered = annual?.covered === true

  if (extraHolidays.has(dateKey)) {
    isWorkday = false
    calendarCovered = true
    holidayName = 'custom holiday'
  } else if (extraWorkdays.has(dateKey)) {
    isWorkday = true
    calendarCovered = true
  } else if (annual?.days[dateKey]) {
    const [name, offDay] = annual.days[dateKey]
    isWorkday = !offDay
    holidayName = offDay ? name : undefined
    calendarCovered = true
  }
  const isPeak = isWorkday && ((minute >= 540 && minute < 720) || (minute >= 840 && minute < 1080))
  return {
    timeZone: BEIJING_TIME_ZONE,
    localDate: dateKey,
    localMinute: minute,
    isWorkday,
    isPeak,
    multiplier: isPeak ? 2 : 1,
    calendarCovered,
    holidayName: holidayName ?? null,
  }
}

export function publicSnapshot(controller, config = {}, now = new Date()) {
  return {
    schemaVersion: 1,
    ...controller.snapshot(),
    pollIntervalSec: config.pollIntervalSec ?? DEFAULT_POLL_INTERVAL_SEC,
    peak: peakStatus(now, config),
  }
}

export { DATE_PATTERN }
