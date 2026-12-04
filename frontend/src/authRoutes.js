export const clerkKey = __REALKYC_CLERK_KEY__
export const clerkRoutes = ['/login', '/register', '/auth/complete', '/auth/sign-out']
const returnKey = 'realkyc:auth-return'
const sessionHintKey = 'realkyc:signed-in'

export function hasSessionHint() {
  try {
    return localStorage.getItem(sessionHintKey) === '1'
  } catch {
    return false
  }
}

export function rememberSession(signedIn) {
  try {
    if (signedIn) localStorage.setItem(sessionHintKey, '1')
    else localStorage.removeItem(sessionHintKey)
  } catch {
    // Sign-in still works when browser storage is unavailable.
  }
}

export function saveAuthReturn(path) {
  try {
    sessionStorage.setItem(returnKey, path)
  } catch {
    // Use the dashboard after sign-in when this tab cannot save a return URL.
  }
}

export function consumeAuthReturn() {
  try {
    const path = sessionStorage.getItem(returnKey)
    sessionStorage.removeItem(returnKey)
    if (path && /^\/(?:dashboard|verify|identity|studio|audits(?:\/[a-f0-9-]+)?)$/.test(path)) return path
  } catch {
    return '/dashboard'
  }
  return '/dashboard'
}
