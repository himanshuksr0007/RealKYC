import { useEffect, useState } from 'react'
import { api, hostedDemo, post } from '../api'

const TOOLS = [
  ['face', 'Selfie comparison'],
  ['name', 'Name match'],
  ['format', 'PAN and masking'],
  ['xml', 'Aadhaar XML'],
  ['location', 'Location'],
  ['providers', 'Provider checks'],
]

function useAction() {
  const [state, setState] = useState({ busy: false, result: null, error: '' })
  async function run(task) {
    setState({ busy: true, result: null, error: '' })
    try { setState({ busy: false, result: await task(), error: '' }) }
    catch (problem) { setState({ busy: false, result: null, error: problem.message }) }
  }
  return { ...state, run }
}

function Result({ action, children }) {
  return <>
    {action.error && <p className="error" role="alert">{action.error}</p>}
    {action.result && <div className="tool-result" role="status">{children(action.result)}</div>}
  </>
}

function encodedFile(file, maxSize) {
  if (!file?.size || file.size > maxSize) throw new Error('Choose a valid file within the stated size limit.')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(new Error('The selected file could not be read.'))
    reader.readAsDataURL(file)
  })
}

function PhotoCheck({ ready }) {
  const action = useAction()
  const [consent, setConsent] = useState(false)
  const [selfie, setSelfie] = useState(null)
  const [reference, setReference] = useState(null)
  return <form className="tool-form" onSubmit={event => {
    event.preventDefault()
    action.run(async () => {
      const [photo, idPhoto] = await Promise.all([encodedFile(selfie, 2_900_000), encodedFile(reference, 2_900_000)])
      return post('/identity/face-compare', { selfie: photo, reference: idPhoto, consent })
    })
  }}>
    <h2>Compare two face images</h2>
    <p>The face model compares one face in each image. This similarity signal is for review. Each file can be up to 2.9 MB.</p>
    {ready === false && <p className="error">The local face models need to be installed.</p>}
    <label className="field">Selfie<input required type="file" accept="image/jpeg,image/png,image/webp" capture="user" onChange={event => setSelfie(event.target.files[0])} /></label>
    <label className="field">Reference photo or ID image<input required type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setReference(event.target.files[0])} /></label>
    <label className="consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />{hostedDemo ? 'I agree to send these sample images to the demo server for comparison.' : 'I agree to compare these images on this device.'}</label>
    <button className="button primary" disabled={!consent || ready !== true || action.busy}>{action.busy ? 'Comparing…' : 'Compare faces'}</button>
    <Result action={action}>{result => <><strong>{result.similar ? 'Similarity above the model threshold' : 'Similarity below the model threshold'}</strong><p>Cosine similarity {result.score} · Model threshold {result.threshold}</p></>}</Result>
  </form>
}

function NameCheck() {
  const action = useAction()
  return <form className="tool-form" onSubmit={event => {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    action.run(() => post('/identity/name-match', data))
  }}>
    <h2>Compare two names</h2>
    <p>Compare the claimed and document names with punctuation, casing and token-order normalization.</p>
    <label className="field">Claimed name<input name="claimed" autoComplete="off" required maxLength={120} /></label>
    <label className="field">Document name<input name="document" autoComplete="off" required maxLength={120} /></label>
    <button className="button primary" disabled={action.busy}>Compare names</button>
    <Result action={action}>{result => <><strong>{Math.round(result.similarity * 100)}% name similarity</strong><p>{result.similar ? 'Similar text' : 'Review the spelling or name order'}</p></>}</Result>
  </form>
}

function FormatCheck() {
  const action = useAction()
  return <form className="tool-form" onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = String(form.get('number')).trim().toUpperCase()
    action.run(() => {
      if (form.get('kind') === 'pan') {
        if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(value)) throw new Error('Enter a 10-character PAN in the expected format.')
        return { headline: 'PAN format matches', detail: 'Registry verification requires an authorized provider.' }
      }
      const digits = value.replace(/[ -]/g, '')
      if (!/^[0-9]{12}$/.test(digits)) throw new Error('Enter a 12-digit Aadhaar number.')
      return { headline: 'XXXX XXXX ' + digits.slice(-4), detail: 'Only the last four digits are visible.' }
    })
    event.currentTarget.elements.number.value = ''
  }}>
    <h2>PAN format and Aadhaar masking</h2>
    <p>Check or mask a number in this browser. The full value stays on this page.</p>
    <label className="field">Check<select name="kind"><option value="pan">PAN format</option><option value="aadhaar">Mask Aadhaar number</option></select></label>
    <label className="field">Document number<input name="number" autoComplete="off" required maxLength={20} /></label>
    <button className="button primary">Run local check</button>
    <Result action={action}>{result => <><strong>{result.headline}</strong><p>{result.detail}</p></>}</Result>
  </form>
}

function XMLCheck({ ready }) {
  const action = useAction()
  const [consent, setConsent] = useState(false)
  return <form className="tool-form" onSubmit={event => {
    event.preventDefault()
    const file = new FormData(event.currentTarget).get('xml')
    action.run(async () => post('/identity/aadhaar-xml', { file: await encodedFile(file, 1_000_000), consent }))
  }}>
    <h2>Verify signed Aadhaar XML</h2>
    <p>Extract the XML from your UIDAI download on your device before selecting it here. The verifier checks the signature against the operator’s trusted UIDAI certificate.</p>
    {ready === false && <p className="error">A trusted UIDAI signing certificate is required to enable this check.</p>}
    <label className="field">Offline XML, up to 1 MB<input name="xml" type="file" accept=".xml,text/xml,application/xml" required /></label>
    <label className="consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />{hostedDemo ? 'I agree to send this sample XML to the demo server for verification.' : 'I agree to local verification of this file.'}</label>
    <button className="button primary" disabled={!consent || ready !== true || action.busy}>Verify signature</button>
    <Result action={action}>{result => <><strong>Signature validated</strong><p>{result.masked_number}</p></>}</Result>
  </form>
}

function LocationCheck() {
  const action = useAction()
  return <div className="tool-form">
    <h2>Check browser location availability</h2>
    <p>Allow location access to see the device’s reported accuracy. The app keeps coordinates out of requests and audit records.</p>
    <button className="button primary" disabled={action.busy} onClick={() => action.run(() => new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('Device location is unavailable in this browser.'))
      navigator.geolocation.getCurrentPosition(position => resolve({ accuracy: Math.round(position.coords.accuracy) }),
        error => reject(new Error(error.code === 1 ? 'Location permission was declined.' : 'The device could not report a location.')),
        { timeout: 10000, maximumAge: 0 })
    }))}>{action.busy ? 'Requesting location…' : 'Check location'}</button>
    <Result action={action}>{result => <><strong>Location available</strong><p>Reported accuracy ±{result.accuracy} m</p></>}</Result>
    <p className="tool-note">VPN and proxy reputation require a network intelligence provider.</p>
  </div>
}

function ProviderChecks({ status }) {
  return <div className="tool-form">
    <h2>External verification providers</h2>
    <dl className="fields">
      <div><dt>DigiLocker document fetch</dt><dd>Partner credentials and an authorized journey are required.</dd></div>
      <div><dt>CKYC and KRA</dt><dd>Institution credentials are required for registry fetch or submission.</dd></div>
      <div><dt>Bank account ownership</dt><dd>A bank verification provider is required.</dd></div>
      <div><dt>Aadhaar AUA/KUA</dt><dd>UIDAI-authorized online authentication is required.</dd></div>
    </dl>
    <DigioPan ready={status?.digio_pan} />
  </div>
}

function DigioPan({ ready }) {
  const action = useAction()
  if (!ready) return <p className="tool-note">Digio PAN verification is awaiting provider credentials.</p>
  return <form onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    action.run(() => post('/identity/digio-pan', { pan: String(form.get('pan')).trim().toUpperCase(), consent: form.has('consent') }))
    event.currentTarget.elements.pan.value = ''
  }}>
    <h3>Digio PAN verification</h3>
    <label className="field">PAN number<input name="pan" required maxLength={10} autoComplete="off" /></label>
    <label className="consent"><input type="checkbox" required name="consent" />I agree to send this PAN to Digio for registry verification.</label>
    <button className="button secondary" disabled={action.busy}>Check PAN with Digio</button>
    <Result action={action}>{result => <strong>{result.verified ? 'Digio reported a valid PAN' : 'Digio returned a result requiring review'}</strong>}</Result>
  </form>
}

export default function IdentityConsole() {
  const [active, setActive] = useState('face')
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    api('/identity/status', { signal: controller.signal }).then(setStatus).catch(problem => {
      if (!controller.signal.aborted) setError(problem.message)
    })
    return () => controller.abort()
  }, [])
  return <main id="main" className="wrap workspace">
    <div className="workspace-heading"><div><p className="eyebrow">IDENTITY SUITE</p><h1>Verification console</h1><p>Run an individual identity check without opening a full video session.</p></div></div>
    <div className="tool-layout">
      <nav className="surface tool-nav" aria-label="Identity checks">{TOOLS.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === active} onClick={() => setActive(key)}>{name}</button>
      ))}</nav>
      <section className="surface panel flow" key={active}>
        {error && <p className="error" role="alert">{error}</p>}
        {active === 'face' && <PhotoCheck ready={status?.face_models} />}
        {active === 'name' && <NameCheck />}
        {active === 'format' && <FormatCheck />}
        {active === 'xml' && <XMLCheck ready={status?.aadhaar_certificate} />}
        {active === 'location' && <LocationCheck />}
        {active === 'providers' && <ProviderChecks status={status} />}
      </section>
    </div>
  </main>
}
