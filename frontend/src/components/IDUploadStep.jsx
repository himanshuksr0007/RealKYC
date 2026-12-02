import { useEffect, useRef, useState } from 'react'
import { post } from '../api'

export default function IDUploadStep({ run, requireName, nextLabel, onComplete }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [docType, setDocType] = useState('auto')
  const [claimedName, setClaimedName] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const scanRequest = useRef(null)

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => () => scanRequest.current?.abort(), [])

  function selectFile(event) {
    const next = event.target.files[0]
    setResult(null)
    setError('')
    setPreview('')
    if (next && (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type) || next.size > 5_500_000)) {
      setError('Choose a JPEG, PNG, or WebP image smaller than 5.5 MB.')
      setFile(null)
      event.target.value = ''
      return
    }
    setFile(next || null)
  }

  async function scan() {
    if (!file) return
    setLoading(true)
    setError('')
    setResult(null)
    const controller = new AbortController()
    scanRequest.current = controller
    try {
      const image = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error('The file could not be read.'))
        reader.readAsDataURL(file)
      })
      setResult(await post('/runs/' + run + '/document', { image, doc_type: docType, claimed_name: claimedName }, controller.signal))
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return (
    <>
      <h2>Scan a document</h2>
      <p>Use a clear photo with the document number and identity fields visible.</p>
      <label className="field">Document type
        <select value={docType} disabled={loading} onChange={event => { setDocType(event.target.value); setResult(null) }}>
          <option value="auto">Detect automatically</option><option value="aadhaar">Aadhaar</option>
          <option value="pan">PAN card</option><option value="passport">Indian passport</option>
          <option value="dl">Indian driving licence</option>
        </select>
      </label>
      <label className="field">Claimed name {requireName ? '(required by workflow)' : '(optional)'}
        <input autoComplete="off" maxLength={120} value={claimedName} disabled={loading}
          onChange={event => { setClaimedName(event.target.value); setResult(null) }} />
      </label>
      <label className="field upload">
        <strong>{file?.name || 'Choose a document image'}</strong>
        <span>JPEG, PNG or WebP · up to 5.5 MB</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={loading} onChange={selectFile} />
      </label>
      {preview && <img className="document-preview" src={preview} alt="Selected document preview" />}
      {error && <p className="error" role="alert">{error}</p>}
      {result?.warning && <p className="error" role="alert">{result.warning}</p>}
      {result && <dl className="fields" aria-live="polite">
        <div><dt>Document type</dt><dd>{result.doc_type.toUpperCase()}</dd></div>
        <div><dt>Masked number</dt><dd>{result.id_suffix ? (result.doc_type === 'aadhaar' ? 'XXXX XXXX ' : '•••• ') + result.id_suffix : 'Unreadable'}</dd></div>
        <div><dt>Name</dt><dd>{result.full_name || 'Unreadable'}</dd></div>
        <div><dt>Date of birth</dt><dd>{result.dob || 'Unreadable'}</dd></div>
        <div><dt>OCR confidence</dt><dd>{Math.round(result.confidence * 100)}%</dd></div>
        {result.name_similarity != null && <div><dt>Claimed name similarity</dt><dd>{Math.round(result.name_similarity * 100)}%</dd></div>}
      </dl>}
      <div className="actions">
        <button className={'button ' + (result ? 'secondary' : 'primary')} disabled={!file || loading || (requireName && !claimedName.trim())} onClick={scan}>
          {loading ? 'Reading document…' : result ? 'Scan again' : 'Extract fields'}
        </button>
        {result?.ready && <button className="button primary" disabled={loading} onClick={onComplete}>{nextLabel}</button>}
      </div>
    </>
  )
}
