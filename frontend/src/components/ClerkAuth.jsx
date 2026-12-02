import { useEffect, useRef, useState } from 'react'
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react'
import { dark } from '@clerk/ui/themes'
import { api } from '../api'
import { clerkKey, consumeAuthReturn } from '../authRoutes'

const signIn = '/login'
const signUp = '/register'
const complete = '/auth/complete'
const logout = '/auth/sign-out'
const path = location.pathname.replace(/\/$/, '')
const appearance = {
  theme: dark,
  options: { socialButtonsVariant: 'iconButton' },
  variables: {
    colorPrimary: '#ff5665',
    colorPrimaryForeground: '#1e070c',
    colorDanger: '#ff6e7b',
    colorSuccess: '#ffc6ce',
    colorWarning: '#f5a9b2',
    colorBackground: '#171519',
    colorInput: '#21171d',
    colorInputForeground: '#f5f0f1',
    colorForeground: '#f5f0f1',
    colorMutedForeground: '#b3a8ad',
    colorBorder: '#353035',
    borderRadius: '0.65rem',
    fontFamily: '"Space Grotesk", system-ui, sans-serif',
  },
  elements: {
    rootBox: 'clerk-form-root',
    cardBox: 'clerk-form-frame',
    card: 'clerk-form-card',
    socialButtons: 'clerk-social-buttons',
    socialButtonsIconButton: 'clerk-social-button',
    socialButtonsProviderIcon: 'clerk-social-icon',
    formFieldInput: 'clerk-field-input',
    formButtonPrimary: 'clerk-continue',
    footerActionLink: 'clerk-footer-link',
  },
}
const localization = {
  signIn: { start: { title: 'Sign in to RealKYC', subtitle: 'Open your verification workspace.' } },
  signUp: { start: { subtitle: 'Create your identity verification workspace.' } },
}

function SessionTransition({ signingOut }) {
  const { isLoaded, isSignedIn, getToken } = useAuth()
  const { signOut } = useClerk()
  const { isLoaded: profileLoaded, user } = useUser()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const completedSignOut = useRef(null)

  useEffect(() => {
    if (!isLoaded || (!signingOut && !profileLoaded)) return
    if (signingOut) {
      if (!isSignedIn) {
        location.replace('/')
        return
      }
      if (!completedSignOut.current) {
        completedSignOut.current = signOut({ redirectUrl: '/' }).catch(() => {
          completedSignOut.current = null
          setError('Your local session ended. Clerk could not finish signing out.')
        })
      }
      return
    }
    if (!isSignedIn) {
      location.replace(signIn)
      return
    }
    const controller = new AbortController()
    async function exchange() {
      try {
        const token = await getToken()
        if (controller.signal.aborted) return
        if (!token) throw new Error('Clerk did not return an active session.')
        await api('/auth/clerk/session', {
          method: 'POST',
          data: { name: (user?.fullName || user?.username || 'Member').slice(0, 80) },
          token,
          signal: controller.signal,
        })
        if (!controller.signal.aborted) location.replace(consumeAuthReturn())
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem.message)
      }
    }
    exchange()
    return () => controller.abort()
  }, [isLoaded, isSignedIn, profileLoaded, user, signingOut, attempt, getToken, signOut])

  return <div className="clerk-message">
    <h1>{signingOut ? 'Signing out' : 'Opening your workspace'}</h1>
    {error ? <>
      <p className="error" role="alert">{error}</p>
      <button className="button secondary" onClick={() => { setError(''); setAttempt(value => value + 1) }}>Try again</button>
    </> : <p role="status">{signingOut ? 'Closing your Clerk session…' : 'Confirming your sign-in…'}</p>}
  </div>
}

function AuthContent() {
  const { isLoaded, isSignedIn } = useAuth()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (isLoaded) return
    const timeout = setTimeout(() => setSlow(true), 12000)
    return () => clearTimeout(timeout)
  }, [isLoaded])
  if (!isLoaded) return <div className="clerk-message">
    <p role="status">{slow ? 'Clerk is taking longer than expected. Check your connection or use local sign-in.' : 'Loading secure sign-in…'}</p>
    {slow && <a className="button secondary" href="/local-login">Use local sign-in</a>}
  </div>
  if (path === logout) return <SessionTransition signingOut />
  if (path === complete || isSignedIn) return <SessionTransition />

  const register = path === signUp
  return <>
    <div className="clerk-brand">
      <span className="brand-icon" aria-hidden="true">⌗</span>
      <span>REAL<b>KYC</b></span>
    </div>
    {register
      ? <SignUp routing="hash" signInUrl={signIn} forceRedirectUrl={complete} />
      : <SignIn routing="hash" signUpUrl={signUp} forceRedirectUrl={complete} />}
    <a className="local-auth-link" href={register ? '/local-register' : '/local-login'}>{register ? 'Create an offline account' : 'Use an existing local account'}</a>
  </>
}

export default function ClerkAuth() {
  return (
    <ClerkProvider publishableKey={clerkKey} appearance={appearance} localization={localization} telemetry={false}
      signInUrl={signIn} signUpUrl={signUp} signInForceRedirectUrl={complete}
      signUpForceRedirectUrl={complete} afterSignOutUrl="/">
      <main className="clerk-page" id="main">
        <header className="clerk-page-header wrap"><a className="brand" href="/"><span className="brand-icon" aria-hidden="true">⌗</span><span>REAL<b>KYC</b></span></a></header>
        <div className="clerk-page-content"><AuthContent /></div>
      </main>
    </ClerkProvider>
  )
}
