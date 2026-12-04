import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { api, hostedDemo, post } from './api'
import { clerkKey, clerkRoutes, hasSessionHint, rememberSession, saveAuthReturn } from './authRoutes'
import LivenessStep from './components/LivenessStep'
import IDUploadStep from './components/IDUploadStep'
import WorkflowPreview from './components/WorkflowPreview'
import WorkflowMap from './components/WorkflowMap'
import brandMark from './assets/realkyc-mark.png'
import panCardSpecimen from './assets/pan-card-specimen.jpg'
import aadhaarCardSpecimen from './assets/aadhaar-card-specimen.png'

const STAGES = [
  { key: 'camera', name: 'Camera screening', glyph: '⌗', detail: 'Local binary patterns and spatial frequencies measure face texture in the camera feed.' },
  { key: 'document', name: 'Document OCR', glyph: '▤', detail: 'Read the document number, name and date of birth from an image with local OCR.' },
  { key: 'audit', name: 'Evidence audit', glyph: '◎', detail: 'Cross-check anonymous camera and OCR signals, then sign the result into the local audit chain.' },
]
const CAPABILITIES = ['Face screening', 'Document OCR', 'Signed audits', hostedDemo ? 'Synthetic demo' : 'Local processing']
const ClerkAuth = lazy(() => import('./components/ClerkAuth'))
const IdentityConsole = lazy(() => import('./components/IdentityConsole'))
const WorkflowStudio = lazy(() => import('./components/WorkflowStudio'))

function Link({ to, go, children, ...props }) {
  return <a {...props} href={to} onClick={event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    go(to)
  }}>{children}</a>
}

function Brand({ go }) {
  return <Link className="brand" to="/" go={go} aria-label="RealKYC home"><img className="brand-icon" src={brandMark} width="34" height="34" alt="" /><span>REAL<b>KYC</b></span></Link>
}

function useMotion(root) {
  useEffect(() => {
    const node = root.current
    const query = window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)')
    function move(event) {
      if (!query.matches) return
      node.style.setProperty('--pointer-x', event.clientX + 'px')
      node.style.setProperty('--pointer-y', event.clientY + 'px')
      node.dataset.pointer = 'visible'
      const target = event.target.closest('[data-glow], .button')
      if (!target) return
      const rect = target.getBoundingClientRect()
      target.style.setProperty('--local-x', (event.clientX - rect.left) + 'px')
      target.style.setProperty('--local-y', (event.clientY - rect.top) + 'px')
    }
    function hide() { node.removeAttribute('data-pointer') }
    function scroll() {
      const full = document.documentElement.scrollHeight - window.innerHeight
      node.style.setProperty('--scroll', full > 0 ? window.scrollY / full : 0)
    }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerout', eventLeave)
    window.addEventListener('blur', hide)
    window.addEventListener('scroll', scroll, { passive: true })
    function eventLeave(event) { if (!event.relatedTarget) hide() }
    scroll()
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerout', eventLeave)
      window.removeEventListener('blur', hide)
      window.removeEventListener('scroll', scroll)
    }
  }, [root])
}

function CapabilityStrip() {
  return <section className="capability-strip" aria-label="RealKYC capabilities">
    <ul className="wrap">
      {CAPABILITIES.map(capability => <li key={capability}><i aria-hidden="true" />{capability}</li>)}
    </ul>
  </section>
}

function Landing({ user, go }) {
  const [stage, setStage] = useState(0)
  const gesture = useRef(null)
  const skipClick = useRef(false)
  function cycle(direction) {
    setStage(current => (current + direction + STAGES.length) % STAGES.length)
  }
  function tilt(event) {
    if (event.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    event.currentTarget.style.setProperty('--tilt-x', (-y * 17) + 'deg')
    event.currentTarget.style.setProperty('--tilt-y', (x * 17) + 'deg')
    event.currentTarget.style.setProperty('--orb-light-x', (44 + x * 52) + '%')
    event.currentTarget.style.setProperty('--orb-light-y', (27 + y * 52) + '%')
  }
  return (
    <main id="main" className="landing">
      <section className="hero wrap">
        <div className="hero-copy">
          <p className="eyebrow"><span className="signal" /> {hostedDemo ? 'HOSTED RESEARCH DEMO' : 'LOCAL VIDEO IDENTITY'}</p>
          <h1>Verify identity.<br /><em>Keep it private.</em></h1>
          <p className="lede">{hostedDemo ? 'Explore camera screening, document OCR and signed audits with sample data. Verification runs on the demo server.' : 'Run camera screening, document OCR and evidence audits on the device in front of you.'}</p>
          <div className="actions">
            <Link className="button primary" to="/verify" go={go}>Start verification</Link>
            <a className="button secondary" href="#workflow">Explore the workflow</a>
          </div>
          <div className="hero-meta"><span>{hostedDemo ? 'SERVER PROCESSING' : 'ON-DEVICE PROCESSING'}</span><span>{hostedDemo ? 'USE SAMPLE DATA' : 'NO BIOMETRIC UPLOADS'}</span></div>
        </div>

        <div className="scanner" data-mode={stage} onPointerMove={tilt}
          onPointerLeave={event => {
            event.currentTarget.style.setProperty('--tilt-x', '0deg')
            event.currentTarget.style.setProperty('--tilt-y', '0deg')
            event.currentTarget.style.removeProperty('--orb-light-x')
            event.currentTarget.style.removeProperty('--orb-light-y')
          }}>
          <div className="scanner-top"><span>INTERACTIVE PREVIEW</span><span><i className="signal" /> {STAGES[stage].name}</span></div>
          <div className="orbit-stage">
            <div className="orbit-grid" aria-hidden="true" />
            <div className="orbit-track outer" aria-hidden="true" />
            <div className="orbit-track beam" aria-hidden="true" />
            <div className="orbit-track inner" aria-hidden="true" />
            <button className="orb" type="button" data-glow
              onPointerDown={event => {
                if (event.button !== 0) return
                skipClick.current = false
                gesture.current = event.clientX
                event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerUp={event => {
                if (gesture.current === null) return
                const distance = event.clientX - gesture.current
                gesture.current = null
                if (Math.abs(distance) > 34) {
                  skipClick.current = true
                  cycle(distance < 0 ? 1 : -1)
                }
              }}
              onPointerCancel={() => { gesture.current = null }}
              onClick={event => {
                if (!event.detail || !skipClick.current) cycle(1)
                skipClick.current = false
              }}
              onKeyDown={event => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                event.preventDefault()
                cycle(event.key === 'ArrowRight' ? 1 : -1)
              }}
              aria-label={STAGES[stage].key === 'document'
                ? 'Document OCR preview with a sample PAN card. Select next mode.'
                : STAGES[stage].name + ' preview. Select next mode.'}>
              {STAGES[stage].key === 'document'
                ? <span className="scanner-document" aria-hidden="true">
                  <span className="scanner-document-label">Specimen</span>
                  <span className="pan-specimen-card"><img src={panCardSpecimen} alt="" draggable={false} /></span>
                </span>
                : <span className="scanner-image" aria-hidden="true" />}
              <span className="scanner-target" aria-hidden="true"><i /><i /><i /><i /><span /></span>
              <span className="orb-caption"><strong>{STAGES[stage].name}</strong><span>Click or swipe to switch</span></span>
            </button>
            <div className="orbit-controls" role="group" aria-label="Scanner preview modes">
              {['Camera', 'Document', 'Audit'].map((label, index) => <button type="button" key={label} data-glow
                className={'scanner-tag scanner-tag-' + index} aria-pressed={stage === index} onClick={() => setStage(index)}>
                <span aria-hidden="true">{STAGES[index].glyph}</span>{label}
              </button>)}
            </div>
          </div>
          <div className="scanner-bottom" aria-live="polite">{STAGES[stage].detail}</div>
        </div>
      </section>

      <CapabilityStrip />
      <WorkflowPreview stage={stage} setStage={setStage}
        demoLink={<Link className="button primary" to="/dashboard" go={go}>Open demo workspace</Link>} />
      <section id="identity" className="section wrap identity-feature">
        <div>
          <p className="eyebrow">IDENTITY SUITE</p><h2>Verify the evidence behind an ID.</h2>
          <ul className="preview-points"><li>Live camera screening and local document OCR</li><li>Selfie comparison and fuzzy name matching</li><li>PAN format, Aadhaar masking and signed Aadhaar XML</li><li>Consent-based location check</li></ul>
          <Link className="button primary" to="/identity" go={go}>Open verification console</Link>
        </div>
        <div className="surface identity-feature-window">
          <div className="preview-window-bar"><span>REALKYC / IDENTITY</span><span>SYNTHETIC PREVIEW</span></div>
          <div className="identity-feature-preview">
            <figure className="preview-graphic aadhaar-preview document-specimen">
              <img className="aadhaar-specimen-card" src={aadhaarCardSpecimen} width="503" height="320" alt="Front of the UIDAI Aadhaar PVC card sample with placeholder details" loading="lazy" />
              <figcaption>Specimen</figcaption>
            </figure>
            <div className="identity-preview-data"><strong>Document evidence</strong><p>Aadhaar · XXXX XXXX 0000</p><strong>Face comparison</strong><p>Similarity signal for review</p></div>
          </div>
        </div>
      </section>
      <WorkflowMap start={<Link className="button primary" to="/studio" go={go}>Open workflow studio</Link>} />

      <section id="demo" className="wrap section privacy-band">
        <div><p className="eyebrow">CLASSROOM DEMO</p><h2>See a complete audit.</h2><p>Try a labeled sample in the dashboard without turning on the camera or uploading a document.</p></div>
        <Link className="button primary" to="/dashboard" go={go}>{user ? 'Open dashboard' : 'Open demo workspace'}</Link>
      </section>
    </main>
  )
}

function AuthLayout({ register, children }) {
  return <main id="main" className="wrap auth-layout">
    <div className="auth-intro">
      <p className="eyebrow">PERSONAL WORKSPACE</p>
      <h1>{register ? 'Set up your workspace.' : 'Return to your workspace.'}</h1>
      <p>One account for verification sessions and signed audit records.</p>
    </div>
    {children}
  </main>
}

function useLoad(path) {
  const [state, setState] = useState({ data: null, error: '' })
  useEffect(() => {
    const controller = new AbortController()
    api(path, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setState({ data, error: '' })
    }).catch(problem => {
      if (!controller.signal.aborted) setState({ data: null, error: problem.message })
    })
    return () => controller.abort()
  }, [path])
  return state
}

const dateLabel = timestamp => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp))

function RecordList({ records, go }) {
  if (!records.length) return <div className="empty">No matching audit records.</div>
  return <div className="record-list">
    {records.map(row => <Link className="record-row" key={row.audit_id} to={'/audits/' + row.audit_id} go={go}>
      <span><strong>{row.sample ? 'Sample audit' : 'Verification audit'}</strong><small>{row.audit_id.slice(0, 8).toUpperCase()} · {dateLabel(row.timestamp)}</small></span>
      <span className={'status ' + row.verdict.toLowerCase()}>{row.verdict === 'REVIEW' ? 'Needs review' : 'Insufficient evidence'}</span>
    </Link>)}
  </div>
}

function Dashboard({ user, go }) {
  const { data, error } = useLoad('/audits')
  const [busy, setBusy] = useState(false)
  const [demoError, setDemoError] = useState('')
  async function demo() {
    setBusy(true)
    setDemoError('')
    try {
      const record = await post('/demo')
      go('/audits/' + record.audit_id)
    } catch (problem) { setDemoError(problem.message); setBusy(false) }
  }
  return <main id="main" className="wrap workspace">
    <div className="workspace-heading"><div><p className="eyebrow">WORKSPACE</p><h1>Welcome, {user.name}.</h1><p>Start a session or pick up a completed audit.</p></div>
      <Link className="button primary" to="/verify" go={go}>New verification</Link>
    </div>
    <div className="actions workspace-tools"><Link className="button secondary" to="/identity" go={go}>Verification console</Link>
      <Link className="button secondary" to="/studio" go={go}>Workflow studio</Link></div>
    <div className="metrics">
      <div className="surface metric" data-glow><span>Recent audits</span><strong>{data?.length ?? '–'}</strong></div>
      <div className="surface metric" data-glow><span>Needs review</span><strong>{data?.filter(row => row.verdict === 'REVIEW').length ?? '–'}</strong></div>
      <div className="surface metric" data-glow><span>Sample audits</span><strong>{data?.filter(row => row.sample).length ?? '–'}</strong></div>
    </div>
    <div className="dashboard-grid">
      <section className="surface panel"><div className="split"><h2>Recent activity</h2><Link to="/audits" go={go}>View audit log</Link></div>
        {error ? <p className="error" role="alert">{error}</p> : data ? <RecordList records={data.slice(0, 6)} go={go} /> : <p role="status">Loading records…</p>}
      </section>
      <section className="surface panel demo" data-glow><span className="glyph" aria-hidden="true">◎</span><h2>Try a sample audit</h2>
        <p>Run the verdict and signing flow with clearly labeled synthetic evidence.</p>
        <button className="button secondary" disabled={busy} onClick={demo}>{busy ? 'Running sample…' : 'Run sample audit'}</button>
        {demoError && <p className="error" role="alert">{demoError}</p>}
      </section>
    </div>
  </main>
}

function AuditLog({ go }) {
  const { data, error } = useLoad('/audits')
  const [filter, setFilter] = useState('all')
  const [integrity, setIntegrity] = useState('')
  const [checking, setChecking] = useState(false)
  async function verify() {
    setChecking(true)
    try { setIntegrity((await api('/audits/integrity')).valid ? 'Audit chain verified' : 'Audit chain integrity check failed') }
    catch (problem) { setIntegrity(problem.message) }
    finally { setChecking(false) }
  }
  return <main id="main" className="wrap workspace">
    <div className="workspace-heading"><div><p className="eyebrow">WORKSPACE</p><h1>Audit log</h1><p>Your most recent signed verification records.</p></div>
      <button className="button secondary" disabled={checking} onClick={verify}>{checking ? 'Checking…' : 'Verify audit chain'}</button>
    </div>
    {integrity && <p className="integrity" role="status">{integrity}</p>}
    <section className="surface panel">
      <div className="split"><h2>Records</h2><label className="filter">Source
        <select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All records</option><option value="live">Camera sessions</option><option value="sample">Sample audits</option></select>
      </label></div>
      {error ? <p className="error" role="alert">{error}</p> : data
        ? <RecordList records={data.filter(row => filter === 'all' || row.sample === (filter === 'sample'))} go={go} />
        : <p role="status">Loading records…</p>}
    </section>
  </main>
}

function AuditRecord({ id, go }) {
  const { data, error } = useLoad('/audits/' + id)
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'realkyc-audit-' + data.audit_id + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const modelLabels = { presentation: 'Camera evidence', document: 'Document evidence', ownership: 'Face-to-ID ownership' }
  const retryLabel = data?.retry_stage === 'camera' ? 'Retake the camera check' : 'Scan the document again'
  return <main id="main" className="wrap workspace">
    <Link to="/audits" go={go}>Back to audit log</Link>
    {error ? <p className="error" role="alert">{error}</p> : data ? <>
      <div className="workspace-heading">
        <div><p className="eyebrow">{data.sample ? 'SYNTHETIC SAMPLE' : 'VERIFICATION RECORD'}</p>
          <h1>{data.verdict === 'REVIEW' ? 'Ready for human review' : 'More evidence needed'}</h1><p>{dateLabel(data.timestamp)}</p></div>
        <div className="actions">
          {data.retry_stage && <Link className="button primary" to="/verify" go={go}>Start a new verification</Link>}
          <button className="button secondary" onClick={download}>Download JSON</button>
        </div>
      </div>
      <div className="dashboard-grid">
        <section className="surface panel"><h2>What happens next</h2>
          <p>{data.retry_stage ? retryLabel + ' in a new verification.' : 'A reviewer must confirm that the document is authentic and belongs to the person shown.'}</p>
          <h2>Evidence checks</h2>
          <ul className="checks">{data.checks.map(check => <li key={check.name}><span className={check.passed ? 'check-pass' : 'check-review'} aria-hidden="true">{check.passed ? '✓' : '!'}</span>
            <div><strong>{check.name}</strong><p>{check.detail}</p></div></li>)}</ul>
        </section>
        <details className="surface panel audit-details"><summary>Technical details and signature</summary>
          <dl className="fields">
            <div><dt>Record ID</dt><dd>{data.audit_id}</dd></div>
            <div><dt>HMAC signature</dt><dd><code>{data.hash}</code></dd></div>
            <div><dt>Reasoning engine</dt><dd>{data.slm ? data.slm.model : 'Local policy rules'}</dd></div>
            {data.slm && <div><dt>Model review focus</dt><dd>{modelLabels[data.slm.focus]}</dd></div>}
          </dl>
          <h2>Captured signals</h2>
          <dl className="fields">
            <div><dt>Face texture</dt><dd>{Math.round(data.signals.texture * 100)}%</dd></div>
            <div><dt>Spatial frequency</dt><dd>{Math.round(data.signals.frequency * 100)}%</dd></div>
            <div><dt>Head movement</dt><dd>{data.signals.motion_observed ? 'Observed' : 'Insufficient'}</dd></div>
            {data.signals.blink_detected != null && <div><dt>Blink challenge</dt><dd>{data.signals.blink_detected ? 'Detected' : 'Unavailable'}</dd></div>}
            <div><dt>OCR confidence</dt><dd>{Math.round(data.signals.ocr_confidence * 100)}%</dd></div>
            {data.workflow && <div><dt>Workflow revision</dt><dd>{data.workflow.revision || 'Default'}</dd></div>}
          </dl>
        </details>
      </div>
    </> : <p role="status">Loading audit…</p>}
  </main>
}

function Verify({ go }) {
  const [step, setStep] = useState(-1)
  const [run, setRun] = useState(null)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sessionEnded, setSessionEnded] = useState(false)
  const stageProgress = useRef(null)
  useEffect(() => {
    stageProgress.current?.focus()
  }, [step, sessionEnded])

  function handleError(problem) {
    if (problem.status === 404) setSessionEnded(true)
    else setError(problem.message)
  }

  async function begin() {
    setBusy(true)
    setError('')
    try { setRun(await post('/runs')); setStep(0); setSessionEnded(false) }
    catch (problem) { setError(problem.message) }
    finally { setBusy(false) }
  }
  async function audit() {
    setBusy(true)
    setError('')
    try { go('/audits/' + (await post('/runs/' + run.id + '/audit')).audit_id) }
    catch (problem) { handleError(problem); setBusy(false) }
  }
  const stages = run ? [...run.workflow.capture_order, 'audit'].map(key => STAGES.find(stage => stage.key === key)) : STAGES
  const current = stages[step]?.key
  const nextLabel = stages[step + 1]?.key === 'audit' ? 'Continue to audit'
    : stages[step + 1]?.key === 'camera' ? 'Continue to camera' : 'Continue to document'
  return <main id="main" className="wrap workspace">
    <div className="workspace-heading"><div><p className="eyebrow">WORKSPACE</p><h1>New verification</h1><p>{hostedDemo ? 'Try camera and document checks with a synthetic ID.' : 'Capture camera and document evidence on this device.'}</p></div>
      <Link className="button secondary" to="/dashboard" go={go}>Exit session</Link>
    </div>
    <div className="verify-grid">
      <ol className="verify-steps surface panel" aria-label="Verification steps">{stages.map(({ name, glyph }, index) => <li key={name} aria-current={step === index && !sessionEnded ? 'step' : undefined}><span aria-hidden="true">{step > index && !sessionEnded ? '✓' : glyph}</span><div>{name}{step > index && !sessionEnded && <small>Complete</small>}</div></li>)}</ol>
      <section className="surface panel flow" key={step}>
        {sessionEnded && <>
          <h2 ref={stageProgress} tabIndex={-1}>Verification session ended</h2>
          <p>Start a new session to capture your evidence again.</p>
          <button className="button primary" disabled={busy} onClick={begin}>{busy ? 'Starting…' : 'Start a new session'}</button>
        </>}
        {!sessionEnded && step >= 0 && <p className="step-progress" ref={stageProgress} tabIndex={-1}>Step {step + 1} of {stages.length} · {stages[step].name}</p>}
        {step === -1 && <>
          <h2>Before you begin</h2><p>{hostedDemo ? 'RealKYC sends camera frames and the document image to the demo server for in-memory processing. Use a synthetic ID.' : 'RealKYC processes your camera frames and document image in memory on this device.'} Your audit log saves check results and scores.</p>
          <label className="consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /> <span>{hostedDemo ? 'I agree to send my camera frames and sample document image to the demo server.' : 'I agree to local processing of my camera frames and document image.'}</span></label>
          <button className="button primary" disabled={!consent || busy} onClick={begin}>{busy ? 'Starting…' : 'Begin verification'}</button>
        </>}
        {!sessionEnded && current === 'camera' && <LivenessStep run={run.id} nextLabel={nextLabel} onComplete={() => setStep(step + 1)} onSessionEnded={() => setSessionEnded(true)} />}
        {!sessionEnded && current === 'document' && <IDUploadStep run={run.id} nextLabel={nextLabel} requireName={run.workflow.require_name_match} onComplete={() => setStep(step + 1)} onSessionEnded={() => setSessionEnded(true)} />}
        {!sessionEnded && current === 'audit' && <><h2>Review and save your audit</h2><p>Your camera and document checks are complete. Save a signed record of the evidence for human review.</p>
          <button className="button primary" disabled={busy} onClick={audit}>{busy ? 'Auditing evidence…' : 'Run and save audit'}</button></>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    </div>
  </main>
}

export default function App() {
  const root = useRef(null)
  const [path, setPath] = useState(() => location.pathname.replace(/\/$/, '') || '/')
  const [user, setUser] = useState(undefined)
  const [sessionError, setSessionError] = useState('')
  const [sessionAttempt, setSessionAttempt] = useState(0)
  useMotion(root)
  function go(next, replace = false) {
    if (next === location.pathname && !location.hash) return
    if (clerkKey && clerkRoutes.includes(next)) {
      location[replace ? 'replace' : 'assign'](next)
      return
    }
    window.history[replace ? 'replaceState' : 'pushState']({}, '', next)
    setPath(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  useEffect(() => {
    const controller = new AbortController()
    api('/auth/me', { signal: controller.signal }).then(profile => {
      if (controller.signal.aborted) return
      rememberSession(true)
      setUser(profile)
    }).catch(problem => {
      if (!controller.signal.aborted) {
        setUser(null)
        if (problem.status !== 401) setSessionError(hostedDemo ? 'The verification server may be starting. Wait a minute, then reload.' : 'The local service is unavailable. Reload to reconnect.')
      }
    })
    const navigate = () => setPath(location.pathname.replace(/\/$/, '') || '/')
    const expire = () => setUser(null)
    window.addEventListener('popstate', navigate)
    window.addEventListener('realkyc:expired', expire)
    return () => {
      controller.abort()
      window.removeEventListener('popstate', navigate)
      window.removeEventListener('realkyc:expired', expire)
    }
  }, [sessionAttempt])
  const gated = ['/dashboard', '/verify', '/identity', '/studio'].includes(path) || /^\/audits(?:\/[^/]+)?$/.test(path)
  useEffect(() => {
    if (gated && user === null && !sessionError) {
      saveAuthReturn(path)
      go(clerkKey && hasSessionHint() ? '/auth/complete' : '/login', true)
    }
  }, [gated, path, user, sessionError])

  async function logout() {
    try {
      await post('/auth/logout')
      rememberSession(false)
      if (clerkKey) go('/auth/sign-out', true)
      else {
        setUser(null)
        go('/', true)
      }
    } catch (problem) { setSessionError(problem.message) }
  }

  let screen
  if (path === '/') screen = <Landing user={user} go={go} />
  else if (clerkRoutes.includes(path)) {
    const register = path === '/register'
    screen = <AuthLayout register={register}>
      {clerkKey ? <Suspense fallback={<div className="surface form-card" aria-busy="true"><h2>{register ? 'Create an account' : 'Sign in'}</h2><div className="clerk-placeholder" aria-hidden="true" /></div>}>
        <ClerkAuth key={path} register={register} signingOut={path === '/auth/sign-out'} restoring={path === '/auth/complete'} />
      </Suspense> : <section className="surface form-card"><h2>Sign-in unavailable</h2><p>Clerk has not been configured for this deployment.</p></section>}
    </AuthLayout>
  }
  else if (gated && !user) screen = <main id="main" className="wrap workspace">
    {sessionError ? <><p className="error" role="alert">{sessionError}</p>
      <button className="button secondary" onClick={() => { setUser(undefined); setSessionError(''); setSessionAttempt(value => value + 1) }}>Try again</button></>
      : <p role="status">Opening your workspace…</p>}
  </main>
  else if (path === '/dashboard') screen = <Dashboard user={user} go={go} />
  else if (path === '/verify') screen = <Verify go={go} />
  else if (path === '/identity') screen = <IdentityConsole />
  else if (path === '/studio') screen = <WorkflowStudio startLink={<Link className="button primary" to="/verify" go={go}>Start verification</Link>} />
  else if (path === '/audits') screen = <AuditLog go={go} />
  else if (gated) screen = <AuditRecord key={path} id={path.slice(8)} go={go} />
  else screen = <main id="main" className="wrap workspace"><h1>Page unavailable</h1><Link to="/" go={go}>Return home</Link></main>

  return <div className="app" ref={root}>
    <a href="#main" className="skip-link">Skip to content</a>
    <div className="cursor-aura" aria-hidden="true" />
    <header className="site-header">
      <div className="scroll-progress" />
      <div className="wrap topbar">
        <Brand go={go} />
        <nav aria-label="Main navigation">
          {path === '/' && <><a className="landing-nav" href="#workflow">Workflow</a><a className="landing-nav" href="#onboarding">Flow map</a><a className="landing-nav" href="#demo">Sample audit</a></>}
          {user ? <>
            <Link to="/dashboard" go={go} aria-current={path === '/dashboard' ? 'page' : undefined}>Dashboard</Link>
            <Link to="/audits" go={go} aria-current={path.startsWith('/audits') ? 'page' : undefined}>Audit log</Link>
          </> : <Link to="/login" go={go} aria-current={path === '/login' ? 'page' : undefined}>Sign in</Link>}
        </nav>
        {user ? <button className="button small secondary" onClick={logout}>Sign out</button>
          : <Link className="button small secondary" to="/register" go={go}>Create account</Link>}
      </div>
    </header>
    {sessionError && user && <p className="error wrap" role="alert">{sessionError}</p>}
    <Suspense fallback={<main id="main" className="wrap workspace"><p role="status">Opening your workspace…</p></main>}>{screen}</Suspense>
    <footer className="wrap footer"><Brand go={go} /><span>On-device KYC research prototype</span></footer>
  </div>
}
