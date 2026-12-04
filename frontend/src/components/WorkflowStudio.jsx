import { useEffect, useState } from 'react'
import { api, post } from '../api'

const STAGES = { camera: 'Camera screening', document: 'Document OCR', audit: 'Signed audit' }

export default function WorkflowStudio({ startLink }) {
  const [policy, setPolicy] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    api('/workflow', { signal: controller.signal }).then(setPolicy).catch(problem => {
      if (!controller.signal.aborted) setError(problem.message)
    })
    return () => controller.abort()
  }, [])

  function edit(change) {
    setPolicy(current => ({ ...current, ...change }))
    setMessage('')
  }

  function reorder(from, to) {
    if (from === to || from < 0 || from > 1 || to < 0 || to > 1) return
    edit({ capture_order: [...policy.capture_order].reverse() })
  }

  async function save() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      setPolicy(await post('/workflow', policy))
      setMessage('Saved. New verification sessions will use this workflow.')
    } catch (problem) { setError(problem.message) }
    finally { setBusy(false) }
  }

  return <main id="main" className="wrap workspace">
    <div className="workspace-heading">
      <div><p className="eyebrow">NO-CODE ONBOARDING</p><h1>Workflow studio</h1><p>Arrange the capture stages and set evidence rules for new verifications.</p></div>
      {startLink}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {!policy && !error && <p role="status">Loading workflow…</p>}
    {policy && <div className="studio-layout">
      <section className="surface panel studio-settings">
        <h2>Evidence rules</h2>
        <fieldset disabled={busy}>
          <label className="field">Minimum OCR confidence
            <input type="range" min="50" max="95" step="1" value={Math.round(policy.minimum_ocr * 100)}
              onChange={event => edit({ minimum_ocr: Number(event.target.value) / 100 })} />
            <output>{Math.round(policy.minimum_ocr * 100)}%</output>
          </label>
          <label className="consent"><input type="checkbox" checked={policy.require_name_match}
            onChange={event => edit({ require_name_match: event.target.checked })} />Require a similar claimed and extracted name</label>
          <label className="consent"><input type="checkbox" checked={policy.require_birth_date}
            onChange={event => edit({ require_birth_date: event.target.checked })} />Require a readable date of birth</label>
        </fieldset>
        <div className="actions"><button className="button primary" disabled={busy} onClick={save}>Save workflow</button></div>
        {message && <p className="tool-result" role="status">{message}</p>}
      </section>
      <section className="surface studio-canvas">
        <div className="preview-window-bar"><span>CAPTURE PLAN</span><span>{policy.revision ? 'REVISION ' + policy.revision : 'DEFAULT WORKFLOW'}</span></div>
        <ol className="studio-nodes">
          {[...policy.capture_order, 'audit'].map((stage, index) => <li key={stage} className="studio-node"
            draggable={stage !== 'audit' && !busy}
            onDragStart={event => event.dataTransfer.setData('text/plain', stage)}
            onDragOver={event => { if (!busy && stage !== 'audit') event.preventDefault() }}
            onDrop={event => {
              event.preventDefault()
              const from = policy.capture_order.indexOf(event.dataTransfer.getData('text/plain'))
              if (!busy) reorder(from, index)
            }}>
            <span className="glyph" aria-hidden="true">{stage === 'camera' ? '⌗' : stage === 'document' ? '▤' : '◎'}</span>
            <strong>{STAGES[stage]}</strong>
            <small>{stage === 'audit' ? 'Review required' : 'Retry if evidence is insufficient'}</small>
            {stage !== 'audit' && <button type="button" className="text-button" disabled={busy}
              onClick={() => reorder(index, 1 - index)} aria-label={'Move ' + STAGES[stage] + (index === 0 ? ' later' : ' earlier')}>{index === 0 ? 'Move later' : 'Move earlier'}</button>}
          </li>)}
        </ol>
      </section>
    </div>}
  </main>
}
