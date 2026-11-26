export default function VerdictStep({ verdict, onRestart }) {
  if (!verdict) return null

  const verdictConfig = {
    PASS: {
      title: 'KYC Completed',
      subtitle: 'Thanks for submitting your document and live selfie. Your identity has been verified locally.',
      sealFill: '#0B0D14',
      pillBg: 'bg-[#444CE7] text-white',
      tagClass: 'bg-[#444CE7]/15 text-[#2F2798] border border-[#444CE7]/25',
    },
    REVIEW: {
      title: 'Review Required',
      subtitle: 'Borderline confidence detected — manual compliance review is recommended.',
      sealFill: '#B45309',
      pillBg: 'bg-amber-600 text-white',
      tagClass: 'bg-amber-100 text-amber-900 border border-amber-300',
    },
    FAIL: {
      title: 'Verification Failed',
      subtitle: 'Critical liveness or credential validation check failed.',
      sealFill: '#C81E1E',
      pillBg: 'bg-red-600 text-white',
      tagClass: 'bg-red-100 text-red-800 border border-red-300',
    },
  }

  const cfg = verdictConfig[verdict.verdict] || verdictConfig.REVIEW

  return (
    <div className="flex flex-col items-center text-center">
      {/* Scalloped Verification Badge (1:1 Image 3 adapted to Image 6 palette) */}
      <div className="relative mt-2 flex h-24 w-24 items-center justify-center">
        <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-lg">
          <path
            d="M50 4 L59 12 L71 8 L76 20 L88 22 L87 34 L96 42 L90 53 L95 64 L85 71 L84 83 L72 85 L66 95 L54 91 L44 96 L36 87 L24 89 L20 77 L9 74 L11 62 L3 53 L10 43 L6 31 L17 26 L19 14 L31 15 L39 5 Z"
            fill={cfg.sealFill}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-white">
          {verdict.verdict === 'PASS' ? (
            <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          ) : verdict.verdict === 'REVIEW' ? (
            <span className="text-3xl font-black">!</span>
          ) : (
            <svg className="h-9 w-9" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          )}
        </div>
      </div>

      <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-[#0B0D14]">
        {cfg.title}
      </h2>
      <p className="mt-1 max-w-xs text-xs font-medium text-[#0B0D14]/65 leading-relaxed">
        {cfg.subtitle}
      </p>

      {/* Score & Verdict Pill */}
      <div className="mt-3 flex items-center gap-2">
        <span className={`badge-pill ${cfg.pillBg}`}>
          VERDICT: {verdict.verdict}
        </span>
        <span className="badge-pill bg-white text-[#0B0D14] border border-[#0B0D14]/15">
          Score: {Math.round(verdict.overall_score * 100)}%
        </span>
      </div>

      {/* 5-Point Verification Checks */}
      <div className="mt-4 w-full space-y-1.5 text-left">
        {verdict.checks?.map((check, i) => (
          <div
            key={i}
            className="flex items-start gap-2.5 rounded-2xl bg-white/85 px-3.5 py-2.5 border border-[#0B0D14]/10"
          >
            <span
              className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                check.passed ? 'bg-[#444CE7]' : 'bg-red-600'
              }`}
            >
              {check.passed ? '✓' : '✗'}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0B0D14] truncate">{check.name}</span>
                <span className={`text-[11px] font-extrabold ${check.passed ? 'text-emerald-700' : 'text-red-700'}`}>
                  {Math.round(check.score * 100)}%
                </span>
              </div>
              <p className="text-[10px] font-medium text-[#0B0D14]/60 leading-snug mt-0.5">
                {check.detail}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* SLM Rationale */}
      <div className="mt-3 w-full rounded-2xl bg-[#0B0D14] p-4 text-left text-white shadow-md">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#7280FF]">
            Local SLM Audit Rationale
          </span>
          <span className="text-[10px] font-semibold text-white/50">On-Device</span>
        </div>
        <p className="text-xs leading-relaxed text-white/85">{verdict.rationale}</p>
      </div>

      {/* Recommendations */}
      {verdict.recommendations?.length > 0 && (
        <div className="mt-3 w-full rounded-2xl bg-white/80 p-3 text-left border border-[#444CE7]/20">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#444CE7]">
            Recommendations
          </span>
          <ul className="mt-1 space-y-0.5">
            {verdict.recommendations.map((r, i) => (
              <li key={i} className="text-[11px] font-medium text-[#0B0D14]/80">
                → {r}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Compliance Tags & SHA-256 Proof */}
      <div className="mt-3 w-full rounded-2xl bg-white/80 p-3 text-left border border-[#0B0D14]/10">
        <div className="flex flex-wrap gap-1.5 mb-2">
          {verdict.compliance_tags?.map((tag) => (
            <span key={tag} className={`badge-pill ${cfg.tagClass}`}>
              {tag}
            </span>
          ))}
        </div>
        <div className="font-mono text-[10px] text-[#0B0D14]/60 break-all">
          <span className="font-bold text-[#0B0D14]">SHA-256: </span>
          {verdict.hash}
        </div>
      </div>

      {/* Bottom Pill CTA (1:1 Image 3) */}
      <button onClick={onRestart} className="pill-dark mt-5 w-full">
        <span>‹</span> Back to home
      </button>
    </div>
  )
}
