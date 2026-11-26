import { useEffect, useRef, useState, useCallback } from 'react'
import axios from 'axios'

const CAPTURE_INTERVAL_MS = 400
const FRAMES_TO_PASS = 5
const FRAMES_SAMPLE  = 20

export default function LivenessStep({ sessionId, onDone, onTelemetry }) {
  const videoRef    = useRef(null)
  const canvasRef   = useRef(null)
  const streamRef   = useRef(null)
  const intervalRef = useRef(null)
  const inFlightRef = useRef(false)

  const [status, setStatus]           = useState('idle')   // idle|starting|running|done|error
  const [result, setResult]           = useState(null)
  const [liveStreak, setLiveStreak]   = useState(0)
  const [frameCount, setFrameCount]   = useState(0)
  const [latency, setLatency]         = useState(null)
  const [warnings, setWarnings]       = useState([])
  const [cameraError, setCameraError] = useState(null)
  const [apiError, setApiError]       = useState(null)

  const startCamera = useCallback(async () => {
    setStatus('starting')
    setCameraError(null)
    setApiError(null)
    setResult(null)
    setWarnings([])
    setLiveStreak(0)
    setFrameCount(0)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setStatus('running')
    } catch (e) {
      setCameraError(`Camera access denied: ${e.message}`)
      setStatus('error')
    }
  }, [])

  const stopCamera = useCallback(() => {
    clearInterval(intervalRef.current)
    inFlightRef.current = false
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  const captureFrame = useCallback(async () => {
    const video  = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null
    }
    canvas.width  = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.75)
  }, [])

  useEffect(() => {
    if (status !== 'running') return

    let streak = 0
    let count  = 0
    let lastResult = null

    intervalRef.current = setInterval(async () => {
      if (inFlightRef.current) return
      const frame = await captureFrame()
      if (!frame) return

      inFlightRef.current = true
      count++
      setFrameCount(count)

      try {
        const t0  = performance.now()
        const res = await axios.post('/api/liveness/analyze', { frame, session_id: sessionId })
        const lat = Math.round(performance.now() - t0)
        setLatency(lat)
        setApiError(null)

        const data = res.data
        lastResult = data
        setResult(data)
        setWarnings(data.warnings || [])
        onTelemetry?.(data, lat)

        if (data.is_live) {
          streak++
          setLiveStreak(streak)
        } else {
          streak = 0
          setLiveStreak(0)
        }

        if (streak >= FRAMES_TO_PASS) {
          clearInterval(intervalRef.current)
          stopCamera()
          setStatus('done')
          onDone(lastResult)
        } else if (count >= FRAMES_SAMPLE) {
          clearInterval(intervalRef.current)
          stopCamera()
          setStatus('done')
        }
      } catch (err) {
        const msg = err.response?.data?.detail || err.message || 'Liveness API unreachable'
        setApiError(`Analysis error: ${msg}`)
        console.error('Liveness API error:', err)
        if (count >= FRAMES_SAMPLE) {
          clearInterval(intervalRef.current)
          stopCamera()
          setStatus('done')
        }
      } finally {
        inFlightRef.current = false
      }
    }, CAPTURE_INTERVAL_MS)

    return () => clearInterval(intervalRef.current)
  }, [status, sessionId, captureFrame, stopCamera, onDone, onTelemetry])

  useEffect(() => () => stopCamera(), [stopCamera])

  const ringClass =
    result?.is_live
      ? 'ring-live'
      : result && !result.is_live
      ? 'ring-spoof'
      : 'ring-detecting'

  const bracketColor =
    result?.is_live
      ? '#10B981'
      : result?.face_detected
      ? '#5D6BFF'
      : result
      ? '#EF4444'
      : '#FFFFFF'

  const streakPct = Math.min(100, Math.round((liveStreak * 100) / FRAMES_TO_PASS))

  return (
    <div className="flex flex-col items-center text-center">
      {/* Title matching reference Identity Verification card */}
      <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B0D14]">
        Identity Verification
      </h2>
      <p className="mt-0.5 text-xs sm:text-sm font-medium text-[#0B0D14]/65">
        Please look into the camera and hold still
      </p>

      {/* Mobile Camera Viewfinder (combining Image 1/2 scanner + Image 4/5 brackets) */}
      <div className="relative mt-4 w-full max-w-[290px]">
        <div
          className={`relative mx-auto aspect-[3/4] w-full overflow-hidden rounded-[24px] bg-[#0B0D14] transition-all duration-300 ${ringClass}`}
        >
          <video
            ref={videoRef}
            className="h-full w-full object-cover -scale-x-100"
            muted
            playsInline
          />

          {/* Idle / Starting Overlay */}
          {(status === 'idle' || status === 'starting') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#17144D] via-[#0B0D14] to-[#06070B] px-6 text-white">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white/10 border border-white/20">
                <svg className="h-7 w-7 text-[#EDE8FD]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </div>
              <p className="text-sm font-bold text-white">
                {status === 'starting' ? 'Starting camera…' : 'Ready for Live Face Scan'}
              </p>
              <p className="mt-1 text-[11px] text-white/65">
                Tap the shutter button below to begin
              </p>
            </div>
          )}

          {/* Crisp Corner Brackets (1:1 with Images 1, 2, 4, 5) */}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 240 320"
            fill="none"
          >
            <path d="M36 70V52C36 45.373 41.373 40 48 40H66" stroke={bracketColor} strokeWidth="2.8" strokeLinecap="round" />
            <path d="M174 40H192C198.627 40 204 45.373 204 52V70" stroke={bracketColor} strokeWidth="2.8" strokeLinecap="round" />
            <path d="M36 212V230C36 236.627 41.373 242 48 242H66" stroke={bracketColor} strokeWidth="2.8" strokeLinecap="round" />
            <path d="M204 212V230C204 236.627 198.627 242 192 242H174" stroke={bracketColor} strokeWidth="2.8" strokeLinecap="round" />
          </svg>

          {/* Live Face Tracking Box */}
          {result?.face_box && result?.frame_size && status === 'running' && (
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100"
              viewBox={`0 0 ${result.frame_size[0]} ${result.frame_size[1]}`}
              preserveAspectRatio="xMidYMid slice"
              fill="none"
            >
              <rect
                x={result.face_box[0]}
                y={result.face_box[1]}
                width={result.face_box[2]}
                height={result.face_box[3]}
                rx="12"
                stroke={result.is_live ? '#10B981' : '#5D6BFF'}
                strokeWidth="4"
              />
            </svg>
          )}

          {/* Bottom Camera Overlay with Caption + Circular Shutter (1:1 Image 1 & 2) */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#06070B] via-[#06070B]/80 to-transparent px-4 pb-3.5 pt-12 text-center">
            <p className="text-xs font-bold text-white">
              {status === 'running'
                ? result?.face_detected
                  ? result.is_live
                    ? 'Liveness verified · Hold still'
                    : 'Face detected · Hold steady'
                  : 'Align your face in the middle'
                : status === 'done'
                ? result?.is_live
                  ? 'Liveness Confirmed ✓'
                  : result?.face_detected
                  ? 'Low Liveness Score'
                  : 'No Face Detected'
                : 'Align your face in the middle'}
            </p>
            <p className="mt-0.5 text-[10px] text-white/70">
              {status === 'running'
                ? `Frame ${frameCount}/${FRAMES_SAMPLE} · Blink naturally`
                : 'Make sure your face is inside the box'}
            </p>

            {/* Circular Camera Shutter Bar (Image 1 & 2 bottom bar) */}
            <div className="mt-3 flex items-center justify-center relative">
              {(status === 'idle' || status === 'error') && (
                <button
                  type="button"
                  onClick={startCamera}
                  aria-label="Start camera liveness scan"
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/80 p-1 hover:scale-105 active:scale-95 transition-transform"
                >
                  <span className="h-full w-full rounded-full bg-white" />
                </button>
              )}

              {status === 'starting' && (
                <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#5D6BFF]">
                  <span className="h-5 w-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                </div>
              )}

              {status === 'running' && (
                <button
                  type="button"
                  onClick={() => {
                    stopCamera()
                    setStatus('idle')
                    setResult(null)
                  }}
                  aria-label="Stop camera scan"
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-red-400 p-2 hover:scale-105 transition-transform"
                >
                  <span className="h-4 w-4 rounded-sm bg-red-500" />
                </button>
              )}

              {status === 'done' && (
                <button
                  type="button"
                  onClick={startCamera}
                  aria-label="Retake liveness scan"
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#5D6BFF] p-1 hover:scale-105 transition-transform"
                >
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#0B0D14]">
                    ↺
                  </span>
                </button>
              )}

              {/* Right status indicator icon (matching Image 1 & 2 flash icon position) */}
              <span
                title="Local Anti-Spoof Engine"
                className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-xs text-white/80"
              >
                {result?.blink_detected ? '👁' : '⚡'}
              </span>
            </div>
          </div>
        </div>
        <canvas ref={canvasRef} className="hidden" />
      </div>

      {/* Live Streak & Compact Telemetry */}
      <div className="mt-3.5 w-full max-w-[290px] rounded-2xl bg-white/80 px-4 py-2.5 border border-[#0B0D14]/10">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#0B0D14]/75 mb-1.5">
          <span>Liveness Streak</span>
          <span className="text-[#444CE7]">{liveStreak} / {FRAMES_TO_PASS} frames</span>
        </div>
        <div className="score-track-light">
          <div
            className={`score-fill ${
              liveStreak >= FRAMES_TO_PASS
                ? 'bg-emerald-500'
                : 'bg-gradient-to-r from-[#5D6BFF] to-[#2F2798]'
            }`}
            style={{ width: `${streakPct}%` }}
          />
        </div>

        {result && (
          <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
            <MiniStat label="Score" value={`${Math.round((result.score || 0) * 100)}%`} ok={result.is_live} />
            <MiniStat label="Texture" value={`${Math.round((result.texture_score || 0) * 100)}%`} ok={result.texture_score >= 0.45} />
            <MiniStat label="Freq" value={`${Math.round((result.frequency_score || 0) * 100)}%`} ok={result.frequency_score >= 0.45} />
            <MiniStat label="Latency" value={`${latency ?? '—'}ms`} ok={latency !== null && latency < 350} />
          </div>
        )}
      </div>

      {/* Warnings & Errors */}
      {warnings.length > 0 && (
        <div className="mt-2.5 w-full max-w-[290px] rounded-xl border border-amber-500/40 bg-amber-100/90 px-3 py-2 text-left">
          {warnings.map((w, i) => (
            <p key={i} className="text-[11px] font-semibold text-amber-900">⚠ {w}</p>
          ))}
        </div>
      )}

      {cameraError && (
        <div className="mt-2.5 w-full max-w-[290px] rounded-xl border border-red-500/40 bg-red-100 px-3 py-2">
          <p className="text-[11px] font-semibold text-red-800">{cameraError}</p>
        </div>
      )}

      {apiError && (
        <div className="mt-2.5 w-full max-w-[290px] rounded-xl border border-red-500/40 bg-red-100 px-3 py-2">
          <p className="text-[11px] font-semibold text-red-800">{apiError}</p>
        </div>
      )}

      {/* Explicit Action Buttons */}
      <div className="mt-3.5 flex w-full max-w-[290px] items-center justify-center gap-2.5">
        {(status === 'idle' || status === 'error') && (
          <button onClick={startCamera} className="pill-dark w-full">
            Start Face Verification
          </button>
        )}

        {status === 'done' && (
          <>
            <button onClick={startCamera} className="pill-dark flex-1">
              Retry Scan
            </button>
            {result && (
              <button onClick={() => onDone(result)} className="pill-indigo flex-1 px-4">
                Continue →
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function MiniStat({ label, value, ok }) {
  return (
    <div className={`rounded-xl px-1.5 py-1.5 border ${ok ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-[#0B0D14]/10 bg-[#0B0D14]/5'}`}>
      <div className="text-[9px] font-semibold uppercase tracking-wider text-[#0B0D14]/55">{label}</div>
      <div className={`text-[11px] font-extrabold ${ok ? 'text-emerald-700' : 'text-[#0B0D14]'}`}>{value}</div>
    </div>
  )
}
