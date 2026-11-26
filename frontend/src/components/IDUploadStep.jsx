import { useState, useRef } from 'react'
import axios from 'axios'

const DOC_CARDS = [
  {
    value: 'passport',
    label: 'Passport',
    sub: 'MRZ Biometric',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
  {
    value: 'dl',
    label: 'Full driving licence',
    sub: 'State RTO',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" />
      </svg>
    ),
  },
  {
    value: 'aadhaar',
    label: 'Identity card',
    sub: 'Aadhaar UIDAI',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
      </svg>
    ),
  },
  {
    value: 'pan',
    label: 'PAN card',
    sub: 'Taxpayer ID',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
      </svg>
    ),
  },
]

export default function IDUploadStep({ onDone, onBack, onParsed }) {
  const fileRef = useRef(null)
  const [preview, setPreview] = useState(null)
  const [b64, setB64]         = useState(null)
  const [docType, setDocType] = useState('auto')
  const [loading, setLoading] = useState(false)
  const [result, setResult]   = useState(null)
  const [error, setError]     = useState(null)

  const handleFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setResult(null)
    setError(null)
    const reader = new FileReader()
    reader.onload = (ev) => {
      setPreview(ev.target.result)
      setB64(ev.target.result)
    }
    reader.readAsDataURL(file)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile({ target: { files: [file] } })
  }

  const handleParse = async () => {
    if (!b64) return
    setLoading(true)
    setError(null)
    try {
      const res = await axios.post('/api/id/parse', { image: b64, doc_type: docType })
      setResult(res.data)
      onParsed?.(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'ID parsing failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col">
      {/* Header matching Image 2 ("Verify your identity") */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B0D14]">
            Verify your identity
          </h2>
          <p className="mt-0.5 text-xs font-medium text-[#0B0D14]/65">
            Please submit one of the document below.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDocType('auto')}
          className={`rounded-full px-3 py-1 text-[10px] font-bold transition-all ${
            docType === 'auto'
              ? 'bg-[#444CE7] text-white shadow-sm'
              : 'bg-white/80 text-[#0B0D14]/70 hover:bg-white'
          }`}
        >
          Auto
        </button>
      </div>

      {/* Vector Illustration matching Image 2 (shown before preview upload) */}
      {!preview && (
        <div className="my-3 flex justify-center">
          <svg className="h-28 w-36" viewBox="0 0 180 140" fill="none">
            {/* Phone outline */}
            <rect x="46" y="10" width="76" height="118" rx="14" fill="#FFFFFF" stroke="#0B0D14" strokeWidth="1.5" strokeOpacity="0.25" />
            <rect x="74" y="16" width="20" height="3.5" rx="1.75" fill="#0B0D14" fillOpacity="0.8" />
            {/* Face profile silhouette */}
            <circle cx="84" cy="48" r="11" stroke="#444CE7" strokeWidth="1.5" fill="#EDE8FD" />
            <path d="M68 70C68 62.268 75.163 58 84 58C92.837 58 100 62.268 100 70" stroke="#444CE7" strokeWidth="1.5" strokeLinecap="round" />
            {/* ID lines */}
            <rect x="64" y="79" width="38" height="4" rx="2" fill="#0B0D14" fillOpacity="0.2" />
            <rect x="64" y="88" width="26" height="4" rx="2" fill="#0B0D14" fillOpacity="0.15" />
            {/* Verified check badge */}
            <circle cx="44" cy="62" r="14" fill="#EDE8FD" stroke="#444CE7" strokeWidth="1.5" />
            <path d="M38.5 62L42.2 65.7L49.5 58.5" stroke="#444CE7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            {/* Hand / scanner accent */}
            <path d="M114 78C123 70 132 76 132 88V116H104" stroke="#0B0D14" strokeWidth="1.5" strokeOpacity="0.35" strokeLinecap="round" fill="#F5F2FE" />
            <rect x="108" y="114" width="28" height="10" rx="4" fill="#5D6BFF" />
          </svg>
        </div>
      )}

      {/* 2x2 Document Selector Grid (matching Image 2) */}
      <div className="grid grid-cols-2 gap-2.5">
        {DOC_CARDS.map((doc) => {
          const selected = docType === doc.value
          return (
            <button
              key={doc.value}
              type="button"
              onClick={() => setDocType(doc.value)}
              className={`flex flex-col items-center justify-center rounded-2xl p-3 text-center transition-all border ${
                selected
                  ? 'bg-white border-[#444CE7] ring-2 ring-[#5D6BFF]/25 shadow-md'
                  : 'bg-white/80 border-white hover:bg-white'
              }`}
            >
              <div
                className={`mb-1.5 flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                  selected ? 'bg-[#444CE7] text-white' : 'bg-[#0B0D14] text-white'
                }`}
              >
                {doc.icon}
              </div>
              <span className="text-xs font-bold text-[#0B0D14]">{doc.label}</span>
              <span className="text-[10px] font-medium text-[#0B0D14]/50">{doc.sub}</span>
            </button>
          )
        })}
      </div>

      {/* Upload Dropzone */}
      <div
        onClick={() => fileRef.current?.click()}
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className="mt-3.5 cursor-pointer rounded-2xl border-2 border-dashed border-[#444CE7]/35 bg-white/75 p-3.5 text-center hover:border-[#444CE7] hover:bg-white transition-all"
      >
        {preview ? (
          <div className="space-y-1.5">
            <img
              src={preview}
              alt="ID preview"
              className="mx-auto max-h-32 rounded-xl object-contain shadow-sm"
            />
            <p className="text-[11px] font-semibold text-[#444CE7]">Click to replace document image</p>
          </div>
        ) : (
          <div className="py-2">
            <p className="text-xs font-bold text-[#0B0D14]">Upload or drag &amp; drop ID photo</p>
            <p className="mt-0.5 text-[10px] font-medium text-[#0B0D14]/55">
              JPG, PNG, WEBP · 100% local OpenCV + Tesseract OCR
            </p>
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>

      {error && (
        <p className="mt-3 rounded-xl border border-red-500/30 bg-red-100 px-3 py-2 text-xs font-semibold text-red-800">
          {error}
        </p>
      )}

      {/* Extracted Credentials Display */}
      {result && (
        <div className="mt-3.5 rounded-2xl bg-white/95 p-3.5 border border-[#444CE7]/20 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B0D14]">
              Extracted Credentials
            </span>
            <span
              className={`badge-pill ${
                result.confidence >= 0.5
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {result.doc_type?.toUpperCase()} · {Math.round(result.confidence * 100)}%
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-left">
            <Field label="Full Name" value={result.full_name} />
            <Field label="ID Number" value={result.id_number} />
            <Field label="Date of Birth" value={result.dob} />
            <Field label="Gender" value={result.gender} />
            <Field label="Expiry" value={result.expiry} />
            <Field label="Nationality" value={result.nationality} />
            {result.address && (
              <div className="col-span-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#0B0D14]/50">Address</span>
                <p className="text-xs font-bold text-[#0B0D14]">{result.address}</p>
              </div>
            )}
          </div>

          {result.warnings?.length > 0 && (
            <div className="mt-2.5 rounded-xl bg-amber-50 border border-amber-300/60 p-2">
              {result.warnings.map((w, i) => (
                <p key={i} className="text-[11px] font-medium text-amber-900">⚠ {w}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="rounded-full border border-[#0B0D14]/20 bg-white/80 px-4 py-3 text-xs font-bold text-[#0B0D14] hover:bg-white transition-all"
        >
          ← Back
        </button>

        {!result ? (
          <button
            type="button"
            onClick={handleParse}
            disabled={!b64 || loading}
            className="pill-dark flex-1"
          >
            {loading ? 'Extracting Fields…' : 'Extract Credentials'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onDone(result)}
            className="pill-indigo flex-1"
          >
            Run Local SLM Audit →
          </button>
        )}
      </div>
    </div>
  )
}

function Field({ label, value }) {
  if (!value) return null
  return (
    <div>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#0B0D14]/50">{label}</span>
      <p className="text-xs font-bold text-[#0B0D14] truncate">{value}</p>
    </div>
  )
}
