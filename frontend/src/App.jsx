import { useState, useCallback, useRef } from 'react'
import Header from './components/Header'
import StepIndicator from './components/StepIndicator'
import LivenessStep from './components/LivenessStep'
import IDUploadStep from './components/IDUploadStep'
import AuditStep from './components/AuditStep'
import VerdictStep from './components/VerdictStep'

const STEPS = ['Face', 'Document', 'Audit', 'Verdict']

export default function App() {
  const stageRef = useRef(null)

  const [step, setStep]                     = useState(0)
  const [sessionId, setSessionId]           = useState(() => `sess_${Date.now()}`)
  const [livenessResult, setLivenessResult] = useState(null)
  const [liveTelemetry, setLiveTelemetry]   = useState(null)
  const [liveLatency, setLiveLatency]       = useState(null)
  const [idResult, setIdResult]             = useState(null)
  const [kycVerdict, setKycVerdict]         = useState(null)
  const [showHelp, setShowHelp]             = useState(false)

  const scrollToStage = () => {
    stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const handleTelemetry = useCallback((data, lat) => {
    setLiveTelemetry(data)
    setLiveLatency(lat)
  }, [])

  const handleLivenessDone = useCallback((result) => {
    setLivenessResult(result)
    setStep(1)
  }, [])

  const handleIdDone = useCallback((result) => {
    setIdResult(result)
    setStep(2)
  }, [])

  const handleAuditDone = useCallback((verdict) => {
    setKycVerdict(verdict)
    setStep(3)
  }, [])

  const handleRestart = useCallback(() => {
    setStep(0)
    setSessionId(`sess_${Date.now()}`)
    setLivenessResult(null)
    setLiveTelemetry(null)
    setLiveLatency(null)
    setIdResult(null)
    setKycVerdict(null)
  }, [])

  const activeLiveness = livenessResult || liveTelemetry

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#06070B] text-white relative">
      <Header onStartClick={scrollToStage} />

      {/* HERO + INTERACTIVE VERIFICATION STAGE */}
      <section className="relative overflow-hidden hero-aura pt-4 pb-12 lg:pt-14 lg:pb-28">
        {/* Decorative Flowing Indigo Vector Curves (matching reference Images 4, 5, 6) */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M-120 690 C 260 520, 620 820, 1020 500 C 1220 340, 1380 420, 1540 310"
            stroke="url(#wireGrad1)"
            strokeWidth="1.2"
          />
          <path
            d="M-80 760 C 310 610, 690 880, 1120 560 C 1290 430, 1410 490, 1560 390"
            stroke="url(#wireGrad2)"
            strokeWidth="1"
          />
          <path
            d="M920 880 C 1080 620, 1260 500, 1480 470"
            stroke="url(#wireGrad1)"
            strokeWidth="1"
          />
          <defs>
            <linearGradient id="wireGrad1" x1="0" y1="0" x2="1440" y2="900" gradientUnits="userSpaceOnUse">
              <stop stopColor="#2F2798" stopOpacity="0.1" />
              <stop offset="0.5" stopColor="#5D6BFF" stopOpacity="0.65" />
              <stop offset="1" stopColor="#EDE8FD" stopOpacity="0.25" />
            </linearGradient>
            <linearGradient id="wireGrad2" x1="0" y1="900" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
              <stop stopColor="#5D6BFF" stopOpacity="0.15" />
              <stop offset="0.6" stopColor="#7280FF" stopOpacity="0.45" />
              <stop offset="1" stopColor="#2F2798" stopOpacity="0.1" />
            </linearGradient>
          </defs>
        </svg>

        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
          {/* Compact Mobile Header (keeps mobile KYC screen immediately above the fold like Images 1-3) */}
          <div className="lg:hidden text-center mb-4">
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              KNOW YOUR CUSTOMER
            </h1>
            <p className="mt-0.5 text-[11px] text-white/65">
              On-device face anti-spoofing · ID OCR · Local SLM audit
            </p>
          </div>

          {/* Desktop Hero Typography (1:1 matching Images 4 & 5) */}
          <div className="hidden lg:block mx-auto max-w-3xl text-center">
            <h1 className="text-[54px] leading-[1.08] font-extrabold tracking-tight text-white">
              KNOW YOUR CUSTOMER
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-base font-normal text-white/75 leading-relaxed">
              Know Your Customer Software helps financial institutions verify real human
              liveness, parse IDs locally, and prevent spoofing and fraud in real time.
            </p>

            {/* Signature Dual CTA Row with Horizontal Hairlines */}
            <div className="mt-7 flex items-center justify-center gap-6">
              <div className="h-px w-28 bg-gradient-to-r from-transparent to-white/25" />
              <button onClick={scrollToStage} className="pill-white uppercase text-xs tracking-wider px-7 py-3">
                Try For Free
              </button>
              <a
                href="#architecture"
                className="inline-flex items-center gap-2.5 text-sm font-semibold text-white/85 hover:text-white transition-colors group"
              >
                <span>System overview</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#06070B] group-hover:translate-x-0.5 transition-transform">
                  →
                </span>
              </a>
              <div className="h-px w-28 bg-gradient-to-l from-transparent to-white/25" />
            </div>
          </div>

          {/* 3-COLUMN OVERLAPPING SHOWCASE + INTERACTIVE KYC STAGE (1:1 Images 4 & 5) */}
          <div
            id="stage"
            ref={stageRef}
            className="mt-2 lg:mt-14 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
          >
            {/* LEFT CASCADING FLOATING DARK CARDS */}
            <div className="hidden lg:flex lg:col-span-4 flex-col gap-5 z-20">
              {/* Data Verification */}
              <div className="glass-card translate-x-6 animate-float">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white text-[#06070B]">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-white">Data Verification</h3>
                    <p className="mt-1 text-xs text-white/60 leading-relaxed">
                      {activeLiveness
                        ? `Texture: ${Math.round((activeLiveness.texture_score || 0) * 100)}% · FFT Freq: ${Math.round((activeLiveness.frequency_score || 0) * 100)}%`
                        : "Don't keep customers waiting with fully automated local verification."}
                    </p>
                  </div>
                </div>
              </div>

              {/* Biometric Verification */}
              <div className="glass-card -translate-x-3">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white text-[#06070B]">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">Biometric Verification</h3>
                      {activeLiveness && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${activeLiveness.face_detected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/60'}`}>
                          {activeLiveness.face_detected ? 'Locked' : 'Scanning'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-white/60 leading-relaxed">
                      {activeLiveness
                        ? `Live score ${Math.round((activeLiveness.score || 0) * 100)}% · Blink: ${activeLiveness.blink_detected ? 'Yes ✓' : 'Waiting'}`
                        : 'See the person behind the screen.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Fraud Detection (overlaps bottom-left of center lavender card like Images 4 & 5) */}
              <div className="glass-card translate-x-10 -mr-10">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white text-[#06070B]">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-white">Fraud Detection</h3>
                    <p className="mt-1 text-xs text-white/60 leading-relaxed">
                      {activeLiveness
                        ? `Threat class: ${activeLiveness.attack_type === 'none' ? 'Clean (No Spoof)' : activeLiveness.attack_type} · ${liveLatency ?? '—'} ms`
                        : 'Reduce fraud losses, protect your brand and customers.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* CENTER LAVENDER VERIFICATION STAGE + PEEKING ID CARD */}
            <div className="lg:col-span-4 relative w-full max-w-[420px] mx-auto z-10">
              {/* Peeking Tilted ID Document Mockup behind right edge (1:1 Images 4 & 5) */}
              <div className="hidden lg:block pointer-events-none absolute -right-24 bottom-12 w-56 rotate-[5deg] rounded-2xl border border-white/25 bg-gradient-to-br from-[#F5F2FE] to-[#DCD4F9] p-3.5 text-[#0B0D14] shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#0B0D14]/15 pb-1.5 mb-2">
                  <span className="rounded bg-[#0B0D14] px-2 py-0.5 text-[9px] font-extrabold tracking-widest text-white">
                    {idResult?.doc_type ? idResult.doc_type.toUpperCase() : 'ID LICENCE'}
                  </span>
                  <span className="text-[9px] font-bold text-[#444CE7]">LOCAL OCR</span>
                </div>
                <div className="space-y-1 text-[10px]">
                  <div className="font-extrabold truncate">{idResult?.full_name || 'SAMPLE CITIZEN'}</div>
                  <div className="font-mono text-[9px] text-[#0B0D14]/70">{idResult?.id_number || '1234 5678 9012'}</div>
                  <div className="text-[9px] text-[#0B0D14]/60">DOB: {idResult?.dob || '01/01/1995'}</div>
                </div>
                <div className="mt-2.5 flex items-center gap-0.5 opacity-75">
                  {[3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 2, 3, 1, 2].map((w, idx) => (
                    <span
                      key={idx}
                      className="h-4 bg-[#0B0D14]"
                      style={{ width: `${w * 2}px` }}
                    />
                  ))}
                </div>
              </div>

              <div className="lavender-stage relative z-10">
                {/* Mobile-Style Top Bar (1:1 Images 1 & 2) */}
                <div className="flex items-center justify-between mb-3">
                  <button
                    type="button"
                    onClick={step === 0 ? handleRestart : () => setStep((s) => Math.max(0, s - 1))}
                    title={step === 0 ? 'Reset session' : 'Go back'}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-[#0B0D14] hover:bg-white transition-colors shadow-sm text-sm font-bold"
                  >
                    {step === 0 ? '✕' : '‹'}
                  </button>

                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B0D14]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#0B0D14]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#444CE7]" />
                    100% On-Device
                  </span>

                  <button
                    type="button"
                    onClick={() => setShowHelp((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-bold text-[#0B0D14] hover:bg-white transition-colors shadow-sm"
                  >
                    <span>ⓘ</span> Help
                  </button>
                </div>

                {showHelp && (
                  <div className="mb-3 rounded-2xl bg-[#0B0D14] p-3 text-left text-[11px] text-white/85 space-y-1">
                    <p className="font-bold text-[#7280FF]">Quick Verification Guide</p>
                    <p>1. Face forward in good lighting — avoid strong backlighting.</p>
                    <p>2. Keep your face inside the corner box and blink naturally.</p>
                    <p>3. Upload Aadhaar, PAN, Passport, or Driving Licence for local OCR.</p>
                  </div>
                )}

                <StepIndicator steps={STEPS} current={step} />

                <div className="mt-4">
                  {step === 0 && (
                    <LivenessStep
                      sessionId={sessionId}
                      onDone={handleLivenessDone}
                      onTelemetry={handleTelemetry}
                    />
                  )}
                  {step === 1 && (
                    <IDUploadStep
                      onDone={handleIdDone}
                      onBack={() => setStep(0)}
                      onParsed={setIdResult}
                    />
                  )}
                  {step === 2 && (
                    <AuditStep
                      sessionId={sessionId}
                      liveness={livenessResult}
                      idData={idResult}
                      onDone={handleAuditDone}
                      onBack={() => setStep(1)}
                    />
                  )}
                  {step === 3 && (
                    <VerdictStep verdict={kycVerdict} onRestart={handleRestart} />
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT FLOATING DARK GLASS CARDS (overlapping peeking ID card like Images 4 & 5) */}
            <div className="hidden lg:flex lg:col-span-4 flex-col gap-5 z-20">
              <div className="glass-card -ml-6 translate-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white text-[#06070B]">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-white">Document Verification</h3>
                    <p className="mt-1 text-xs text-white/60 leading-relaxed">
                      {idResult
                        ? `${idResult.doc_type?.toUpperCase()} parsed (${Math.round((idResult.confidence || 0) * 100)}% conf) · ${idResult.full_name || 'Credential extracted'}`
                        : 'Stop fraud before it impacts your business.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="glass-card ml-4 translate-y-6">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5D6BFF] to-[#2F2798] text-white">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">Local SLM Audit</h3>
                      <span className="text-[10px] font-mono text-[#7280FF]">{sessionId.slice(-6)}</span>
                    </div>
                    <p className="mt-1 text-xs text-white/60 leading-relaxed">
                      {kycVerdict
                        ? `Final Verdict: ${kycVerdict.verdict} (${Math.round(kycVerdict.overall_score * 100)}%) · SHA-256 sealed`
                        : '5-point weighted rule DAG generates an immutable SHA-256 stamped verdict locally.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TECHNOLOGY & ARCHITECTURE SECTION */}
      <section id="technology" className="border-t border-white/10 bg-[#06070B] py-16 sm:py-20">
        <div id="architecture" className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-[#5D6BFF]">
              On-Device Pipeline
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold text-white">
              Three Local Engines. Zero External Data Transmission.
            </h2>
            <p className="mt-2 text-sm text-white/65">
              Built to satisfy strict biometric data sovereignty while maintaining sub-300ms real-time liveness latency.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            <TechCard
              step="01"
              title="Face Anti-Spoofing"
              desc="Multi-cascade Haar detection with histogram equalization, Sobel LBP texture entropy, 2D FFT high-frequency moiré ratios, and temporal blink tracking."
              tags={['Print Defense', 'Replay Defense', '3D Mask']}
            />
            <TechCard
              step="02"
              title="Local ID Document Parser"
              desc="OpenCV denoising, adaptive Gaussian thresholding, sharpening, and local Tesseract OCR with regex field extractors for Aadhaar, PAN, Passport, and DL."
              tags={['Aadhaar', 'PAN', 'Passport MRZ']}
            />
            <TechCard
              step="03"
              title="Local SLM Audit Engine"
              desc="Deterministic 5-check weighted decision DAG cross-audits biometric liveness against document completeness and stamps an immutable SHA-256 verdict."
              tags={['5-Point DAG', 'NL Rationale', 'SHA-256']}
            />
          </div>
        </div>
      </section>

      {/* COMPLIANCE & FOOTER */}
      <section id="compliance" className="border-t border-white/10 bg-gradient-to-b from-[#06070B] to-[#0B0D14] py-14">
        <div className="mx-auto flex max-w-6xl flex-col md:flex-row items-start md:items-center justify-between gap-6 px-4 sm:px-6">
          <div>
            <h3 className="text-lg font-extrabold text-white">
              Compliant by Architecture
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-white/60">
              All facial frames and identity documents stay strictly in local memory.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {['DPDP-2023', 'RBI-KYC-2024', 'FATF-R10', '0-Byte Cloud Telemetry'].map((badge) => (
                <span
                  key={badge}
                  className="rounded-full border border-[#5D6BFF]/35 bg-[#17144D]/60 px-3 py-1 text-[11px] font-bold text-[#EDE8FD]"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="http://localhost:8000/api/docs"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/10 transition-colors"
            >
              Swagger API Docs ↗
            </a>
            <button onClick={scrollToStage} className="pill-white text-xs px-5 py-2.5">
              Launch Scanner
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#06070B] py-5 text-center text-xs text-white/45">
        Real<span className="text-[#5D6BFF] font-bold">KYC</span> v1.0 — Real-Time Mobile Video KYC Face Anti-Spoofing &amp; Identity Audit Engine
      </footer>
    </div>
  )
}

function TechCard({ step, title, desc, tags }) {
  return (
    <div className="glass-card flex flex-col justify-between hover:border-[#5D6BFF]/50">
      <div>
        <span className="text-xs font-extrabold tracking-widest text-[#5D6BFF]">ENGINE {step}</span>
        <h3 className="mt-2 text-lg font-bold text-white">{title}</h3>
        <p className="mt-2 text-xs leading-relaxed text-white/65">{desc}</p>
      </div>
      <div className="mt-5 flex flex-wrap gap-1.5">
        {tags.map((t) => (
          <span key={t} className="rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#EDE8FD]">
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}
