import { DEFAULT_ENDPOINT, DEFAULT_POLL_INTERVAL_SEC, REQUEST_TIMEOUT_MS, assertEndpoint, normalizeUsage, publicSnapshot } from './core.js'

const MAX_RESPONSE_BYTES = 1024 * 1024

async function readJsonLimited(response) {
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (declared > MAX_RESPONSE_BYTES) {
    const error = new Error('Step Plan API response exceeds the 1 MiB safety limit')
    error.responseTooLarge = true
    await response.body?.cancel().catch(() => undefined)
    throw error
  }
  if (!response.body) throw new Error('Step Plan API returned an empty response')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_RESPONSE_BYTES) {
        const error = new Error('Step Plan API response exceeds the 1 MiB safety limit')
        error.responseTooLarge = true
        await reader.cancel()
        throw error
      }
      text += decoder.decode(value, { stream: true })
    }
    text += decoder.decode()
  } finally {
    reader.releaseLock()
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('Step Plan API returned invalid JSON')
  }
}

const STATUS_HTTP = {
  missing_key: 409,
  credential_error: 503,
  unauthorized: 502,
  timeout: 504,
  network_error: 502,
  rate_limited: 429,
  http_error: 502,
  invalid_response: 502,
}

export class UsageController {
  constructor(config = {}, options = {}) {
    this.config = {
      apiKey: config.apiKey ?? '',
      endpoint: assertEndpoint(config.endpoint ?? DEFAULT_ENDPOINT),
      pollIntervalSec: config.pollIntervalSec ?? DEFAULT_POLL_INTERVAL_SEC,
      extraHolidays: config.extraHolidays ?? [],
      extraWorkdays: config.extraWorkdays ?? [],
    }
    this.env = options.env ?? process.env
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch
    this.requestTimeoutMs = options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS
    this.now = options.now ?? (() => new Date())
    this.state = {
      status: 'loading',
      message: null,
      data: null,
      updatedAt: null,
      refreshing: false,
      errorAt: null,
      configured: false,
      keySource: null,
    }
    this.resolveKey = options.resolveKey
    this.disposed = false
    this.timer = undefined
    this.inFlight = undefined
    this.abortController = undefined
  }

  async resolveApiKey() {
    const stored = await this.resolveKey?.()
    if (stored?.trim()) return { value: stored.trim(), source: 'credentials' }
    const explicit = this.config.apiKey.trim()
    if (explicit) return { value: explicit, source: 'config' }
    const environment = this.env.STEP_API_KEY?.trim()
    if (environment) return { value: environment, source: 'environment' }
    return { value: '', source: null }
  }

  view() {
    return publicSnapshot(this, this.config)
  }

  snapshot() {
    return {
      ...this.state,
      stale: this.state.data !== null && this.state.status !== 'ok',
      configured: this.state.configured,
      keySource: this.state.keySource,
      requestTimeoutMs: this.requestTimeoutMs,
    }
  }

  async start() {
    if (this.disposed || this.timer !== undefined) return
    await this.refresh()
    if (!this.disposed) this.schedule()
  }

  schedule() {
    if (this.disposed || this.timer !== undefined) return
    this.timer = setTimeout(() => {
      this.timer = undefined
      void this.refresh().finally(() => this.schedule())
    }, this.config.pollIntervalSec * 1000)
    this.timer.unref?.()
  }

  async refresh() {
    if (this.disposed) return this.snapshot()
    if (this.inFlight) return this.inFlight
    this.inFlight = (async () => {
      let resolved
      try {
        resolved = await this.resolveApiKey()
      } catch {
        this.state = {
          ...this.state,
          status: 'credential_error',
          message: 'Could not read the DSH credential store. The next poll will retry.',
          refreshing: false,
          errorAt: this.now().toISOString(),
        }
        return this.snapshot()
      }
      if (this.disposed) return this.snapshot()
      this.state = { ...this.state, configured: resolved.value !== '', keySource: resolved.source }
      if (!resolved.value) {
        this.state = { ...this.state, status: 'missing_key', message: 'Set apiKey, save a key in the card settings, or set STEP_API_KEY.', refreshing: false }
        return this.snapshot()
      }
      return this.perform(resolved.value)
    })()
    try {
      return await this.inFlight
    } finally {
      this.inFlight = undefined
    }
  }

  async refreshAfterCurrent() {
    const current = this.inFlight
    if (current) await current.catch(() => undefined)
    return this.refresh()
  }

  async perform(apiKey) {
    this.state = { ...this.state, status: this.state.data ? this.state.status : 'loading', refreshing: true, message: null }
    const abort = new AbortController()
    this.abortController = abort
    let timedOut = false
    const timeout = setTimeout(() => {
      timedOut = true
      abort.abort()
    }, this.requestTimeoutMs)
    timeout.unref?.()
    try {
      const response = await this.fetchImpl(this.config.endpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
        redirect: 'error',
        signal: abort.signal,
      })
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined)
        const error = new Error(`Step Plan API returned HTTP ${response.status}`)
        error.httpStatus = response.status
        throw error
      }
      const payload = await readJsonLimited(response)
      let data
      try {
        data = normalizeUsage(payload)
      } catch (cause) {
        const error = new Error(cause instanceof Error ? cause.message : String(cause))
        error.normalization = true
        throw error
      }
      this.state = {
        status: 'ok',
        configured: true,
        keySource: this.state.keySource,
        message: null,
        data,
        updatedAt: this.now().toISOString(),
        refreshing: false,
        errorAt: null,
      }
    } catch (cause) {
      const httpStatus = cause?.httpStatus
      let status = 'network_error'
      let message = cause instanceof Error ? cause.message : String(cause)
      if (timedOut || cause?.name === 'TimeoutError' || cause?.name === 'AbortError') {
        status = 'timeout'
        message = `Step Plan API did not respond within ${Math.ceil(this.requestTimeoutMs / 1000)} seconds.`
      } else if (httpStatus === 401 || httpStatus === 403) {
        status = 'unauthorized'
        message = `Step Plan rejected the API key (HTTP ${httpStatus}). Check apiKey or STEP_API_KEY.`
      } else if (httpStatus === 429) {
        status = 'rate_limited'
        message = 'Step Plan API rate limit reached; the next poll will retry.'
      } else if (httpStatus !== undefined) {
        status = 'http_error'
      } else if (cause?.normalization || cause?.responseTooLarge || cause instanceof SyntaxError || /invalid JSON|schema_version|response\.|credit_buckets|decimal string|remaining Credits|safety limit/i.test(message)) {
        status = 'invalid_response'
      }
      this.state = {
        ...this.state,
        status,
        message,
        refreshing: false,
        errorAt: this.now().toISOString(),
      }
    } finally {
      clearTimeout(timeout)
      if (this.abortController === abort) this.abortController = undefined
    }
    return this.snapshot()
  }

  async dispose() {
    this.disposed = true
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
    this.abortController?.abort()
    await this.inFlight?.catch(() => undefined)
  }
}

export function httpStatus(status) {
  return STATUS_HTTP[status] ?? 200
}

export { DEFAULT_POLL_INTERVAL_SEC }
