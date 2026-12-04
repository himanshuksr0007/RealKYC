import { useEffect, useRef, useState } from 'react'
import { post } from '../api'
import samplePan from '../assets/synthetic-pan.png'

const DOCUMENT_TYPES = { aadhaar: 'Aadhaar', pan: 'PAN card', passport: 'Indian passport', dl: 'Indian driving licence' }

async function prepareImage(file) {
  if (file.type !== 'image/jpeg' || file.size < 1_000_000 || !window.createImageBitmap) return file
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
    const scale = 1800 / Math.max(bitmap.width, bitmap.height)
    if (scale >= 1) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return file
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const resized = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    return resized && resized.size < file.size ? resized : file
  } catch {
    return file
  } finally {
    bitmap?.close()
  }
}

export default function IDUploadStep({ run, requireName, nextLabel, onComplete, onSessionEnded }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [docType, setDocType] = useState('auto')
  const [claimedName, setClaimedName] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [scanStatus, setScanStatus] = useState('')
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
    setScanStatus('Preparing photo…')
    setError('')
    setResult(null)
    const controller = new AbortController()
    scanRequest.current = controller
    try {
      const prepared = await prepareImage(file)
      if (controller.signal.aborted) return
      const image = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error('The file could not be read.'))
        reader.readAsDataURL(prepared)
      })
      if (controller.signal.aborted) return
      setScanStatus('Reading document…')
      setResult(await post('/runs/' + run + '/document', { image, doc_type: docType, claimed_name: claimedName }, controller.signal))
    } catch (problem) {
      if (controller.signal.aborted) return
      if (problem.status === 404) onSessionEnded()
      else setError(problem.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return (
    <>
      <h2>Scan a document</h2>
      <p>Use a well-lit photo with all four corners visible. Avoid glare and check that the number, name and date are readable.</p>
      <p><a className="button secondary" href={samplePan} download="realkyc-synthetic-pan.png">Download synthetic PAN sample</a></p>
      <label className="field">Document type
        <select value={docType} disabled={loading} onChange={event => { setDocType(event.target.value); setResult(null) }}>
          <option value="auto">Detect automatically</option>
          {Object.entries(DOCUMENT_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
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
      {loading && <p className="capture-status" role="status">{scanStatus} Keep this page open.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {result?.warning && <p className="error" role="alert">{result.warning}</p>}
      {result && <section aria-label="Document scan results">
        <p className="capture-status" role="status">{result.ready ? 'Document check complete. Review the extracted fields before continuing.' : 'Check the image and try another scan.'}</p>
        <dl className="fields">
          <div><dt>Document type</dt><dd>{DOCUMENT_TYPES[result.doc_type] || 'Unknown'}</dd></div>
          <div><dt>Masked number</dt><dd>{result.id_suffix ? (result.doc_type === 'aadhaar' ? 'XXXX XXXX ' : '•••• ') + result.id_suffix : 'Unreadable'}</dd></div>
          <div><dt>Name</dt><dd>{result.full_name || 'Unreadable'}</dd></div>
          <div><dt>Date of birth</dt><dd>{result.dob || 'Unreadable'}</dd></div>
          <div><dt>OCR confidence</dt><dd>{Math.round(result.confidence * 100)}%</dd></div>
          {result.name_similarity != null && <div><dt>Claimed name similarity</dt><dd>{Math.round(result.name_similarity * 100)}%</dd></div>}
        </dl>
      </section>}
      <div className="actions">
        <button className={'button ' + (result?.ready ? 'secondary' : 'primary')} disabled={!file || loading || (requireName && !claimedName.trim())} onClick={scan}>
          {loading ? 'Scanning…' : result || (error && file) ? 'Scan again' : 'Scan document'}
        </button>
        {result?.ready && <button className="button primary" disabled={loading} onClick={onComplete}>{nextLabel}</button>}
      </div>
    </>
  )
}
