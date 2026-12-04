export const hostedDemo = !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

const unavailableMessage = hostedDemo
  ? 'The demo server may be starting. Wait a moment, then try this step again.'
  : 'The local verification service is unavailable. Reconnect it, then try this step again.'

export async function api(path, options = {}) {
  const { data, method = 'GET', signal, token } = options
  const headers = {}
  if (data) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = 'Bearer ' + token
  let response
  try {
    response = await fetch('/api' + path, {
      method,
      signal,
      credentials: 'same-origin',
      headers,
      body: data ? JSON.stringify(data) : undefined,
    })
  } catch (problem) {
    if (signal?.aborted || problem.name === 'AbortError') throw problem
    throw new Error(navigator.onLine === false
      ? 'You’re offline. Reconnect, then try this step again.'
      : unavailableMessage)
  }
  const isJson = response.headers.get('content-type')?.includes('application/json')
  const result = isJson ? await response.json() : null
  if (!response.ok) {
    const detail = typeof result?.detail === 'string' ? result.detail : ''
    const error = new Error(detail || (response.status >= 500 ? unavailableMessage : 'Request failed. Try this step again.'))
    error.status = response.status
    if (response.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('realkyc:expired'))
    }
    throw error
  }
  if (!result) throw new Error(hostedDemo ? unavailableMessage : 'The verification server returned an unexpected response. Try again.')
  return result
}

export function post(path, data, signal) {
  return api(path, { method: 'POST', data: data ?? {}, signal })
}
