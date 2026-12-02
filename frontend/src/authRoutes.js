export const clerkKey = __REALKYC_CLERK_KEY__
export const clerkRoutes = ['/login', '/register', '/auth/complete', '/auth/sign-out']
const returnKey = 'realkyc:auth-return'

export function saveAuthReturn(path) {
  sessionStorage.setItem(returnKey, path)
}

export function consumeAuthReturn() {
  const path = sessionStorage.getItem(returnKey)
  sessionStorage.removeItem(returnKey)
  return path && /^\/(?:dashboard|verify|identity|studio|audits(?:\/[a-f0-9-]+)?)$/.test(path) ? path : '/dashboard'
}
