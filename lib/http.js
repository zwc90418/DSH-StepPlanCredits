import { httpStatus } from './service.js'

const ROUTE_PATH = '/api/stepplan-credits'
const MAX_REQUEST_BYTES = 8192

export function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

async function readPayload(request) {
  const text = await request.text()
  if (text.length > MAX_REQUEST_BYTES) throw new Error('Request body is too large')
  return text ? JSON.parse(text) : null
}

/** Exact Fetch route hosted behind DSH's authenticated /api bridge. */
export async function handleRequest(request, execute) {
  if (request.method === 'GET') {
    const result = await execute('get', null)
    return json(result.ok ? 200 : 400, result.ok ? result.value : { error: 'bad-request', message: result.error.message })
  }
  if (request.method === 'POST') {
    const operation = new URL(request.url).searchParams.get('op') || 'refresh'
    let payload
    try {
      payload = await readPayload(request)
    } catch (error) {
      return json(400, { error: 'bad-request', message: error instanceof Error ? error.message : 'Invalid JSON body' })
    }
    const result = await execute(operation, payload)
    if (!result.ok) return json(result.error.code === 'credential_error' ? 503 : 400, { error: result.error.code, message: result.error.message })
    const status = result.value?.status ? httpStatus(result.value.status) : 200
    return json(status, result.value)
  }
  return json(405, { error: 'method_not_allowed', message: 'Use GET to read or POST with an op query parameter.' })
}

export { ROUTE_PATH }
