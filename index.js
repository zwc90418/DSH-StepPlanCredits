import z from '@deepseek-ai/schemastery'
import { DEFAULT_ENDPOINT, DEFAULT_POLL_INTERVAL_SEC, assertEndpoint } from './lib/core.js'
import { UsageController } from './lib/service.js'
import { ROUTE_PATH, handleRequest } from './lib/http.js'

function validateDates(values) {
  for (const value of values) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
      throw new Error(`invalid calendar date: ${value}`)
    }
  }
  return values
}

const dateList = z.transform(z.array(z.string()).required(), validateDates).default([])

export const Config = z.object({
  apiKey: z.string().default('').description('Fallback Step Plan API key. A key saved in card settings or DSH credentials takes precedence; otherwise STEP_API_KEY is used.'),
  endpoint: z.transform(z.string().required(), assertEndpoint).default(DEFAULT_ENDPOINT).description('Step Plan usage API URL; HTTPS is required except for loopback test servers.'),
  pollIntervalSec: z.natural().min(5).max(86400).default(DEFAULT_POLL_INTERVAL_SEC).description('Seconds between background usage requests.'),
  extraHolidays: dateList.default([]).description('Additional Beijing-date holidays (YYYY-MM-DD), useful for future official schedules.'),
  extraWorkdays: dateList.default([]).description('Adjusted working weekends (YYYY-MM-DD), useful for future official schedules.'),
})

const CREDENTIAL_KEY = 'dsh-stepplan-credits/api-key'

export const inject = ['connection', 'credentials']

export function apply(ctx, config) {
  const controller = new UsageController(config ?? {}, {
    resolveKey: async () => {
      const record = await ctx.credentials.readRecord(CREDENTIAL_KEY)
      return record?.kind === 'api-key' ? record.key : undefined
    },
  })
  const view = () => controller.view()
  const failure = (error) => ({
    ok: false,
    error: { code: 'credential_error', message: error instanceof Error ? error.message : String(error), details: {} },
  })
  const execute = async (operation, payload) => {
    if (operation === 'get') return { ok: true, value: view() }
    if (operation === 'refresh') return { ok: true, value: await controller.refresh().then(view) }
    if (operation === 'settings') {
      try {
        const info = await ctx.credentials.describeRecord(CREDENTIAL_KEY)
        return { ok: true, value: { configured: controller.snapshot().configured, writable: info.writable !== false, source: controller.snapshot().keySource } }
      } catch (error) {
        return failure(error)
      }
    }
    if (operation === 'saveKey') {
      const apiKey = payload?.apiKey
      if (typeof apiKey !== 'string' || apiKey.trim().length < 4 || apiKey.length > 4096) {
        return { ok: false, error: { code: 'bad-request', message: 'API key must contain 4–4096 characters.', details: {} } }
      }
      try {
        await ctx.credentials.modifyRecord(CREDENTIAL_KEY, async () => ({ kind: 'api-key', key: apiKey.trim() }))
        return { ok: true, value: await controller.refreshAfterCurrent().then(view) }
      } catch (error) {
        return failure(error)
      }
    }
    if (operation === 'clearKey') {
      try {
        await ctx.credentials.deleteRecord(CREDENTIAL_KEY)
        return { ok: true, value: await controller.refreshAfterCurrent().then(view) }
      } catch (error) {
        return failure(error)
      }
    }
    return { ok: false, error: { code: 'bad-request', message: `Unknown Step Plan operation: ${String(operation)}`, details: {} } }
  }

  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE_PATH,
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: request => handleRequest(request, execute),
  }), 'stepplan-credits: authenticated query, refresh, and settings route')

  ctx.effect(() => {
    void controller.start().catch(() => {
      // Request and credential failures are converted into snapshots.
    })
    return () => controller.dispose()
  }, 'stepplan-credits: polling lifecycle')

  ctx.effect(() => ctx.provide('stepPlanCredits', {
    get: view,
    refresh: () => controller.refresh().then(view),
  }), 'stepplan-credits: read-only Host service')
}
