import React, { useState, useEffect, useRef } from 'react'
import { emptyDesign, mergeStyle } from './palette-engine.js'
import { timeline } from './motion-presets.js'
import { MotionSample, samplePlay } from './motion-sample.jsx'
import { RotateCcw } from 'lucide-react'
import { Field } from './ui.jsx'

const profiles = [
  ['Minimal', 'Quiet', 'Short fades', 110],
  ['Professional', 'Focused', 'Steady transitions', 100],
  ['Playful', 'Spring', 'Elastic feedback', 100],
  ['Cinematic', 'Showcase', 'Layered reveals', 85],
]
export function MotionDesk({ p, patch }) {
  const [kind, choose] = useState('Page')
  const [tick, repeat] = useState(0)
  const stage = useRef()
  const [reduce, setReduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const design = p.studio.advanced || emptyDesign()
  const speed = p.studio.easy?.speed || 100
  const config = mergeStyle(design, '', p.mode)
  const clip = timeline(p.studio.id, config, p.motion)[kind]
  const duration = clip ? Math.round((clip.duration * 100) / speed) : 0
  const signature = JSON.stringify(clip)
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReduce(mq.matches)
    mq.addEventListener('change', change)
    return () => mq.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    if (!reduce && clip && stage.current?.getClientRects().length)
      return samplePlay(stage.current, kind, { ...clip, duration, repeat: 1 })
  }, [signature, kind, duration, tick, reduce])
  const apply = (preset, rate) => {
    patch(
      { motion: true, easy: { ...p.studio.easy, speed: rate }, advanced: { ...design, preset } },
      { key: 'preset' },
    )
    repeat((v) => v + 1)
  }
  const background = design.motion.Background?.effect || ''
  return (
    <section className="motionDesk">
      <h3>Motion profiles</h3>
      <div className="profileGrid">
        {profiles.map(([preset, label, help, rate]) => (
          <button
            key={preset}
            aria-pressed={p.motion && design.preset === preset}
            onClick={() => apply(preset, rate)}
          >
            <b>{label}</b>
            <small>{help}</small>
          </button>
        ))}
      </div>
      <small>Profiles set the base timing. Individual effects and screen overrides take priority.</small>
      <div className="motionBench" aria-hidden="true" inert ref={stage}>
        <MotionSample kind={kind} />
      </div>
      <div className="benchActions">
        <select aria-label="Preview animation" value={kind} onChange={(e) => choose(e.target.value)}>
          {['Page', 'Buttons', 'Cards', 'Navigation', 'Charts', 'Success', 'Error', 'Background'].map(
            (k) => (
              <option key={k}>{k}</option>
            ),
          )}
        </select>
        <button disabled={!clip || reduce} onClick={() => repeat((v) => v + 1)}>
          <RotateCcw />
          Replay
        </button>
      </div>
      <small role="status">
        {reduce
          ? 'Reduced motion is on for this device.'
          : !p.motion
            ? 'Transitions are off.'
            : clip
              ? clip.name + ' · ' + duration + ' ms'
              : 'No animation for this selection.'}
      </small>
      <Field
        label="Background motion"
        value={background}
        options={[
          { value: '', label: 'Use profile' },
          'None',
          'Aurora',
          'Moving mesh',
          'Floating shapes',
          'Gradient drift',
          'Particles',
        ]}
        onChange={(effect) => {
          const bg = { ...design.motion.Background }
          if (effect) bg.effect = effect
          else delete bg.effect
          choose('Background')
          patch(
            { advanced: { ...design, motion: { ...design.motion, Background: bg } } },
            { key: 'fx/Background' },
          )
        }}
      />
    </section>
  )
}
