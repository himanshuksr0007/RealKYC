import panCardSpecimen from '../assets/pan-card-specimen.jpg'

const PREVIEWS = [
  {
    tab: 'Camera',
    heading: 'Check face presentation.',
    points: ['One face in view', 'Texture and frequency signals', 'Frames processed in memory'],
    fields: [['Source', 'Device camera'], ['Signals', 'Texture · Frequency · Motion'], ['Frame storage', 'Discarded after scoring']],
  },
  {
    tab: 'Document',
    heading: 'Read the fields that matter.',
    points: ['Local OCR', 'Supported identity document formats', 'Masked document number'],
    fields: [['Document type', 'PAN card'], ['Document number', '•••• 234A'], ['Date of birth', 'DD/MM/YYYY (placeholder)']],
  },
  {
    tab: 'Audit',
    heading: 'Review the signed evidence.',
    points: ['Camera and OCR checks in one report', 'Tamper-evident signatures', 'Downloadable audit record'],
    fields: [['Verdict', 'Needs review'], ['Ownership', 'Manual check required'], ['Record integrity', 'Signed audit chain']],
  },
]

export default function WorkflowPreview({ stage, setStage, startLink }) {
  const preview = PREVIEWS[stage]
  function moveTab(event) {
    const next = {
      ArrowLeft: (stage + PREVIEWS.length - 1) % PREVIEWS.length,
      ArrowRight: (stage + 1) % PREVIEWS.length,
      Home: 0,
      End: PREVIEWS.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setStage(next)
    event.currentTarget.querySelectorAll('[role="tab"]')[next].focus()
  }

  return (
    <section id="workflow" className="section wrap">
      <p className="eyebrow">WORKFLOW</p>
      <h2>From camera to audit.</h2>
      <div className="preview-tabs" role="tablist" aria-label="Verification stages" onKeyDown={moveTab}>
        {PREVIEWS.map(({ tab }, index) => (
          <button key={tab} type="button" className="preview-tab" role="tab" id={'workflow-tab-' + index}
            aria-controls={'workflow-panel-' + index} aria-selected={stage === index}
            tabIndex={stage === index ? 0 : -1} onClick={() => setStage(index)}>{tab}</button>
        ))}
      </div>
      {PREVIEWS.map(({ tab }, index) => (
        <div key={tab} className="preview-panel" role="tabpanel" hidden={stage !== index} tabIndex={stage === index ? 0 : -1}
          id={'workflow-panel-' + index} aria-labelledby={'workflow-tab-' + index}>
          {stage === index && (
            <>
              <div className="preview-copy">
                <h3>{preview.heading}</h3>
                <ul className="preview-points">{preview.points.map(point => <li key={point}>{point}</li>)}</ul>
                {startLink}
              </div>
              <div className="preview-window surface" data-glow>
                <div className="preview-window-bar"><span>REALKYC / {preview.tab.toUpperCase()}</span><span>ILLUSTRATIVE PREVIEW</span></div>
                <div className="preview-window-content">
                  {index === 1 ? (
                    <figure className="preview-graphic document-specimen">
                      <span className="pan-specimen-card"><img src={panCardSpecimen} alt="Front of the published PAN card sample with placeholder details" /></span>
                      <figcaption>Specimen</figcaption>
                    </figure>
                  ) : (
                    <div className={'preview-graphic preview-graphic-' + index} aria-hidden="true">
                      {index === 0 ? <span className="preview-focus" /> : <div className="preview-seal">✓</div>}
                    </div>
                  )}
                  <dl className="preview-fields">
                    {preview.fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                  </dl>
                </div>
              </div>
            </>
          )}
        </div>
      ))}
    </section>
  )
}
