import React, { useState, useEffect, useRef } from 'react'
import { emptyDesign, mergeStyle } from './palette-engine.js'
import { timeline, recipe, choices, channels, rangesFX } from './motion-presets.js'
import { MotionSample, samplePlay } from './motion-sample.jsx'
import { RotateCcw } from 'lucide-react'
import { Field } from './ui.jsx'

const profiles = [
  ['Minimal', 'Quiet', 'Short fades', 110],
  ['Professional', 'Professional', 'Steady transitions', 100],
  ['Playful', 'Spring', 'Elastic feedback', 100],
  ['Cinematic', 'Cinematic', 'Layered reveals', 85],
  ['Static', 'Still', 'No transitions', 100],
  ['Material', 'Smooth', 'Measured feedback', 110],
  ['Luxury', 'Floating', 'Slow highlights', 95],
  ['Energetic', 'Dynamic', 'Active entrances', 115],
  ['Futuristic', 'Futuristic', 'Digital effects', 105],
  ['Organic', 'Organic', 'Gentle cascades', 90],
  ['Liquid', 'Liquid', 'Flowing surfaces', 95],
  ['Retro', 'Retro', 'Stepped motion', 100],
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
      {
        motion: preset !== 'Static',
        easy: { ...p.studio.easy, speed: rate },
        advanced: { ...design, preset },
      },
      { key: 'preset' },
    )
    repeat((v) => v + 1)
  }
  const current = recipe(p.studio.id, design.preset, kind, design.motion[kind])
  const adjust = (diff) => {
    const motion = { ...design.motion }
    if (diff) motion[kind] = { ...motion[kind], ...diff }
    else delete motion[kind]
    patch({ advanced: { ...design, motion } }, { key: 'fx/' + kind })
    repeat((n) => n + 1)
  }
  const background = design.motion.Background?.effect || ''
  return (
    <section className="motionDesk">
      <h3>Motion profiles</h3>
      <div className="profileGrid" role="region" aria-label="Motion presets" tabIndex={0}>
        {profiles.map(([preset, label, help, rate]) => (
          <button
            key={preset}
            aria-pressed={p.motion ? design.preset === preset : preset === 'Static'}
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
          {channels.map((k) => (
            <option key={k}>{k}</option>
          ))}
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
      <details className="timingRack">
        <summary>Tune {kind.toLowerCase()}</summary>
        <div className="stack">
          {Object.entries(choices(kind)).map(([key, list]) => (
            <Field
              key={key}
              label={kind + ' ' + key}
              options={list}
              value={current[key]}
              onChange={(v) => adjust({ [key]: v })}
            />
          ))}
          {[
            'duration',
            'delay',
            'intensity',
            'repeat',
            'distance',
            'stagger',
            'bounce',
            'rotation',
            'scale',
            'opacity',
          ].map((k) => {
            const [min, max, step] = rangesFX[k]
            return (
              <label key={k}>
                {k} · {current[k]}
                {['duration', 'delay', 'stagger'].includes(k) ? ' ms' : ''}
                <input
                  aria-label={kind + ' ' + k}
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={current[k]}
                  onChange={(e) => adjust({ [k]: Number(e.target.value) })}
                />
              </label>
            )
          })}
          <button onClick={() => adjust(null)}>Restore profile for {kind}</button>
        </div>
      </details>
    </section>
  )
}
