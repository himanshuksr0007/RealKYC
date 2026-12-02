import { useState } from 'react'

const NODES = [
  {
    name: 'Camera screening',
    glyph: '⌗',
    action: 'Capture face signals',
    output: 'Texture, frequency and motion observations',
    retry: 'If the face is unclear, adjust the camera and retry.',
  },
  {
    name: 'Document OCR',
    glyph: '▤',
    action: 'Read identity fields',
    output: 'Document type, masked number and field confidence',
    retry: 'If the image is unreadable, upload a clearer document.',
  },
  {
    name: 'Evidence audit',
    glyph: '◎',
    action: 'Sign the audit record',
    output: 'Evidence checks, verdict and integrity signature',
    retry: 'Insufficient evidence calls for a new capture.',
  },
]

export default function WorkflowMap({ start }) {
  const [active, setActive] = useState(0)
  const node = NODES[active]
  return <section id="onboarding" className="section wrap">
    <p className="eyebrow">ONBOARDING MAP</p>
    <div className="map-layout">
      <div className="map-copy">
        <h2>Every step, in view.</h2>
        <p>Select a stage to see how the evidence moves through a RealKYC session.</p>
        <div className="surface map-detail" aria-live="polite">
          <h3>{node.name}</h3>
          <dl>
            <div><dt>Action</dt><dd>{node.action}</dd></div>
            <div><dt>Output</dt><dd>{node.output}</dd></div>
          </dl>
          <p>{node.retry}</p>
        </div>
        {start}
      </div>
      <div className="surface map-board">
        <div className="preview-window-bar"><span>VERIFICATION PIPELINE</span><span>INTERACTIVE MAP</span></div>
        <ol className="map-nodes">
          {NODES.map(({ name, glyph, action }, index) => <li key={name}>
            <button type="button" className="map-node" aria-pressed={index === active} onClick={() => setActive(index)}>
              <span className="glyph" aria-hidden="true">{glyph}</span><span><strong>{name}</strong><small>{action}</small></span>
            </button>
          </li>)}
        </ol>
      </div>
    </div>
  </section>
}
