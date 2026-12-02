import { useEffect, useRef, useState } from 'react'
import { post } from '../api'

const WAITING = { phase: 'idle', message: 'Enable the camera to begin.' }
const NO_BLINK = 'No blink was detected. Camera check stopped. Please try again.'

function stopCapture(capture) {
  if (!capture) return
  capture.controller.abort()
  clearTimeout(capture.frameTimer)
  clearTimeout(capture.watchdog)
  clearInterval(capture.countdownTimer)
  capture.stream?.getTracks().forEach(track => track.stop())
}

function messageFor(problem) {
  if (problem.name === 'NotAllowedError') return 'Camera permission was denied. Allow camera access and try again.'
  if (problem.name === 'NotFoundError') return 'No camera was found. Connect a camera and try again.'
  if (problem.name === 'NotReadableError') return 'Could not start the camera. Close other apps using it and try again.'
  return problem.message || 'Could not capture camera evidence. Please try again.'
}

export default function LivenessStep({ run, nextLabel, onComplete }) {
  const video = useRef(null)
  const active = useRef(null)
  const [view, setView] = useState(WAITING)

  function stop() {
    stopCapture(active.current)
    active.current = null
    if (video.current) video.current.srcObject = null
  }

  useEffect(() => () => stopCapture(active.current), [])

  async function start() {
    const capture = { controller: new AbortController(), warning: '', deadline: null }
    active.current = capture
    const { signal } = capture.controller
    setView({ phase: 'starting', message: 'Waiting for camera access…' })

    function fail(message) {
      if (signal.aborted) return
      stop()
      setView({ phase: 'failed', message })
    }

    function showChallenge(remainingMs) {
      if (capture.deadline === null) {
        capture.deadline = performance.now() + remainingMs
        capture.countdownTimer = setInterval(refresh, 100)
      }
      refresh()
      function refresh() {
        if (signal.aborted) return
        const remaining = capture.deadline - performance.now()
        if (remaining <= 0) {
          fail(capture.warning || NO_BLINK)
          return
        }
        setView({
          phase: 'blink',
          message: capture.warning || 'Please blink',
          seconds: Math.min(5, Math.ceil(remaining / 1000)),
        })
      }
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires localhost and a supported browser.')
      capture.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      if (signal.aborted) {
        capture.stream.getTracks().forEach(track => track.stop())
        return
      }
      capture.stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        fail('The camera stopped unexpectedly. Reconnect it and try again.')
      }, { once: true }))
      video.current.srcObject = capture.stream
      capture.watchdog = setTimeout(() => fail('No camera image was captured. Restart the camera and try again.'), 12000)
      await video.current.play()
      if (signal.aborted) return
      const endpoint = '/runs/' + run
      const { attempt } = await post(endpoint + '/camera-attempt', undefined, signal)
      if (signal.aborted) return
      clearTimeout(capture.watchdog)
      capture.watchdog = setTimeout(() => fail(capture.warning || 'Could not capture usable camera evidence. Please try again.'), 15000)
      setView({ phase: 'assessing', message: 'Center your face and look at the camera.' })

      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not capture an image in this browser. Please try again.')

      async function tick() {
        if (signal.aborted) return
        const started = performance.now()
        try {
          const feed = video.current
          if (feed?.readyState >= 2 && feed.videoWidth && feed.videoHeight) {
            canvas.width = Math.min(feed.videoWidth, 480)
            canvas.height = Math.max(1, Math.min(480, Math.round(feed.videoHeight * canvas.width / feed.videoWidth)))
            context.drawImage(feed, 0, 0, canvas.width, canvas.height)
            const result = await post(endpoint + '/frame', { attempt, image: canvas.toDataURL('image/jpeg', 0.83) }, signal)
            if (signal.aborted) return
            capture.warning = result.warning
            if (result.phase === 'passed' && result.ready) {
              stop()
              setView({ phase: 'done', message: 'Blink detected. Camera check complete.' })
              return
            }
            if (result.phase === 'failed') {
              fail(result.warning || NO_BLINK)
              return
            }
            if (result.phase === 'blink') showChallenge(result.remaining_ms)
            else setView({ phase: 'assessing', message: result.warning })
          }
          if (!signal.aborted) capture.frameTimer = setTimeout(tick, Math.max(0, 62 - (performance.now() - started)))
        } catch (problem) {
          fail(messageFor(problem))
        }
      }
      tick()
    } catch (problem) {
      fail(messageFor(problem))
    }
  }

  const running = ['starting', 'assessing', 'blink'].includes(view.phase)
  return <>
    <h2>Camera check</h2>
    <p>Use even light, look into the camera, and blink when prompted.</p>
    <div className="viewfinder" data-phase={view.phase}>
      <video ref={video} muted playsInline aria-label="Local camera preview" />
      <div className="target" aria-hidden="true" />
      <div className="camera-overlay">
        <strong role={view.phase === 'failed' ? 'alert' : 'status'}>{view.message}</strong>
        {view.phase === 'blink' && <span className="camera-countdown" aria-label="Time remaining">
          Camera stops in <b>{view.seconds}s</b>
        </span>}
      </div>
    </div>
    <div className="actions">
      {view.phase === 'done' ? <button className="button primary" onClick={onComplete}>{nextLabel}</button>
        : running ? <button className="button secondary" onClick={() => { stop(); setView(WAITING) }}>Stop camera</button>
          : <button className="button primary" onClick={start}>{view.phase === 'failed' ? 'Retry camera' : 'Enable camera'}</button>}
    </div>
  </>
}
