import { useState, useEffect } from 'react'
import axios from 'axios'

export default function AuditStep({ sessionId, liveness, idData, onDone, onBack }) {
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState(null)

  const handleAudit = async () => {
    setLoading(true)
    setError(null)
    try {
      const payload = {
        session_id: sessionId,
        liveness: {
          score:           liveness?.score ?? 0,
          is_live:         liveness?.is_live ?? false,
          attack_type:     liveness?.attack_type ?? 'unknown',
          texture_score:   liveness?.texture_score ?? 0,
          frequency_score: liveness?.frequency_score ?? 0,
          blink_detected:  liveness?.blink_detected ?? false,
          face_detected:   liveness?.face_detected ?? false,
        },
        id_data: {
          doc_type:   idData?.doc_type ?? 'unknown',
          full_name:  idData?.full_name ?? null,
          dob:        idData?.dob ?? null,
          id_number:  idData?.id_number ?? null,
          gender:     idData?.gender ?? null,
          confidence: idData?.confidence ?? 0,
        },
      }
      const res = await axios.post('/api/kyc/audit', payload)
      onDone(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'KYC audit request failed.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    handleAudit()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col items-center text-center py-2">
      <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B0D14]">
        Local SLM Cross-Audit
      </h2>
      <p className="mt-1 text-xs sm:text-sm font-medium text-[#0B0D14]/65">
        Cross-auditing biometric liveness signals against extracted ID credentials
      </p>

      {loading && (
        <div className="my-6 flex flex-col items-center gap-5 w-full">
          {/* Glowing Electric Indigo Scanner Ring */}
          <div className="relative flex h-24 w-24 items-center justify-center">
            <div className="absolute inset-0 rounded-full border-4 border-[#444CE7]/20" />
            <div className="absolute inset-0 rounded-full border-4 border-t-[#444CE7] border-r-[#5D6BFF] animate-spin" />
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0B0D14] text-white shadow-lg">
              <svg className="h-6 w-6 text-[#EDE8FD]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
          </div>

          <div className="w-full space-y-2 text-left">
            {[
              'Texture & FFT frequency anti-spoof validation',
              'Temporal blink challenge verification',
              'ID document integrity & confidence check',
              'Mandatory identity field completeness',
              'Biometric face ↔ ID cross-audit & SHA-256 seal',
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-2.5 rounded-xl bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#0B0D14]"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#444CE7] text-[10px] text-white">
                  ✓
                </span>
                {item}
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="mt-5 w-full rounded-2xl border border-red-500/30 bg-red-100 p-4 text-left">
          <p className="text-xs font-bold text-red-800">{error}</p>
          <div className="mt-3 flex gap-2.5">
            <button onClick={handleAudit} className="pill-indigo flex-1 py-2.5 text-xs">
              Retry Audit
            </button>
            <button
              onClick={onBack}
              className="rounded-full border border-[#0B0D14]/20 bg-white px-4 py-2.5 text-xs font-bold text-[#0B0D14]"
            >
              Back
            </button>
          </div>
        </div>
      )}

      {!loading && !error && (
        <div className="mt-5 grid w-full grid-cols-1 sm:grid-cols-2 gap-3 text-left">
          <div className="rounded-2xl bg-white/85 p-4 border border-[#0B0D14]/10">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#444CE7] mb-2">
              Liveness Signal
            </h3>
            <Row label="Score" value={`${Math.round((liveness?.score ?? 0) * 100)}%`} ok={liveness?.is_live} />
            <Row label="Attack" value={liveness?.attack_type ?? '—'} ok={liveness?.attack_type === 'none'} />
            <Row label="Blink" value={liveness?.blink_detected ? 'Detected' : 'None'} ok={liveness?.blink_detected} />
          </div>
          <div className="rounded-2xl bg-white/85 p-4 border border-[#0B0D14]/10">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#444CE7] mb-2">
              ID Credential
            </h3>
            <Row label="Type" value={idData?.doc_type?.toUpperCase() ?? '—'} ok={!!idData?.doc_type} />
            <Row label="Name" value={idData?.full_name ?? '—'} ok={!!idData?.full_name} />
            <Row label="ID" value={idData?.id_number ?? '—'} ok={!!idData?.id_number} />
          </div>
        </div>
      )}
    </div>
  )
}

function Row({ label, value, ok }) {
  return (
    <div className="flex items-center justify-between py-1 text-xs">
      <span className="font-medium text-[#0B0D14]/60">{label}</span>
      <span className={`font-bold ${ok ? 'text-emerald-700' : 'text-red-700'}`}>{value}</span>
    </div>
  )
}
