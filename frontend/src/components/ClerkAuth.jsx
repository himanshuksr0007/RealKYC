import { useEffect, useRef, useState } from 'react'
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react'
import { api } from '../api'
import { clerkKey, consumeAuthReturn, rememberSession } from '../authRoutes'

const signIn = '/login'
const signUp = '/register'
const appearance = {
  options: { socialButtonsVariant: 'iconButton' },
  variables: {
    colorPrimary: '#205bb8',
    colorPrimaryForeground: '#fff',
    colorDanger: '#8d2538',
    colorSuccess: '#126549',
    colorWarning: '#7a490d',
    colorBackground: '#fff',
    colorInput: '#f4f8ff',
    colorInputForeground: '#112945',
    colorForeground: '#112945',
    colorMutedForeground: '#4c6480',
    colorBorder: '#d4e3f7',
    borderRadius: '0.65rem',
    fontSize: '0.875rem',
    spacing: '0.875rem',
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
    headerTitle: 'clerk-title',
    main: 'clerk-main',
    footer: 'clerk-footer',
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
      rememberSession(false)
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
        try {
          await api('/auth/me', { signal: controller.signal })
        } catch (problem) {
          if (problem.status === 401) throw new Error('Allow cookies for this site, then try opening your workspace again.')
          throw problem
        }
        if (controller.signal.aborted) return
        rememberSession(true)
        location.replace(consumeAuthReturn())
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem.message)
      }
    }
    exchange()
    return () => controller.abort()
  }, [isLoaded, isSignedIn, profileLoaded, user, signingOut, attempt, getToken, signOut])

  return <div aria-busy={!error}>
    <h2>{signingOut ? 'Signing out' : 'Opening your workspace'}</h2>
    {error ? <>
      <p className="error" role="alert">{error}</p>
      <button className="button secondary" onClick={() => { setError(''); setAttempt(value => value + 1) }}>Try again</button>
    </> : <div className="clerk-placeholder" aria-hidden="true" />}
  </div>
}

function AuthContent({ register, signingOut, restoring }) {
  const { isLoaded, isSignedIn } = useAuth()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (isLoaded) return
    const timeout = setTimeout(() => setSlow(true), 12000)
    return () => clearTimeout(timeout)
  }, [isLoaded])
  if (!isLoaded) return <div aria-busy={!slow}>
    <h2>{signingOut ? 'Signing out' : restoring ? 'Restoring your session' : register ? 'Create an account' : 'Sign in'}</h2>
    {slow ? <>
      <p className="error" role="alert">Clerk is taking longer than expected.</p>
      <button className="button secondary" onClick={() => location.reload()}>Try again</button>
    </> : <div className="clerk-placeholder" aria-hidden="true" />}
  </div>
  if (signingOut) return <SessionTransition signingOut />
  if (isSignedIn || restoring) return <SessionTransition />

  return register
    ? <SignUp routing="hash" signInUrl={signIn} forceRedirectUrl={signUp} />
    : <SignIn routing="hash" signUpUrl={signUp} forceRedirectUrl={signIn} />
}

export default function ClerkAuth({ register, signingOut, restoring }) {
  return (
    <ClerkProvider publishableKey={clerkKey} appearance={appearance} localization={localization} telemetry={false}
      signInUrl={signIn} signUpUrl={signUp} signInForceRedirectUrl={signIn}
      signUpForceRedirectUrl={signUp} afterSignOutUrl="/">
      <section className="surface form-card clerk-embedded" aria-label={register ? 'Create an account' : 'Sign in'}>
        <AuthContent register={register} signingOut={signingOut} restoring={restoring} />
      </section>
    </ClerkProvider>
  )
}
