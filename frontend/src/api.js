export const hostedDemo = !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

export async function api(path, options = {}) {
  const { data, method = 'GET', signal, token } = options
  const headers = {}
  if (data) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await fetch('/api' + path, {
    method,
    signal,
    credentials: 'same-origin',
    headers,
    body: data ? JSON.stringify(data) : undefined,
  })
  const isJson = response.headers.get('content-type')?.includes('application/json')
  const result = isJson ? await response.json() : null
  if (!result) {
    throw new Error(hostedDemo && (response.status >= 500 || response.ok)
      ? 'The verification server is starting or unavailable. Wait a minute and try again.'
      : 'The verification server returned an unexpected response. Try again.')
  }
  if (!response.ok) {
    const error = new Error(result.detail || 'Request failed. Try again.')
    error.status = response.status
    if (response.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('realkyc:expired'))
    }
    throw error
  }
  return result
}

export function post(path, data, signal) {
  return api(path, { method: 'POST', data: data ?? {}, signal })
}
