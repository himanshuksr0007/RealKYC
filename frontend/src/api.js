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
  const result = await response.json()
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
