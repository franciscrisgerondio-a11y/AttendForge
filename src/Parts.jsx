import React from 'react'
import { options, extras, byId } from './themes.js'
import { Field } from './ui.jsx'
const parts = {
  Cards: ['cardCorner', 'cardInset', 'cardRule', 'shadow'],
  Charts: ['barWidth', 'chart', 'barGap'],
  Buttons: ['buttonHeight', 'buttonCorner', 'buttons'],
  Navigation: ['nav', 'navIcons', 'navMarker'],
  Scanner: ['frameShape', 'frameWidth', 'frameTone'],
  Tables: ['table', 'rowPadding'],
  Forms: ['inputStyle', 'inputCorner'],
}
const limits = {
  cardCorner: [0, 32, 14],
  cardInset: [8, 32, 18],
  barWidth: [15, 95, 66],
  barGap: [0, 8, 0],
  buttonHeight: [44, 60, 44],
  buttonCorner: [0, 30, 10],
  frameWidth: [1, 6, 3],
  rowPadding: [5, 20, 10],
  inputCorner: [0, 22, 10],
}
const variants = {
  cardRule: ['Default', 'Flat', 'Top accent', 'Dashed'],
  navMarker: ['Default', 'Underline', 'Inset', 'Dot'],
  frameShape: ['Default', 'Corners', 'Rounded', 'Square'],
  frameTone: ['White', 'Mint', 'Amber'],
}
const words = (k) =>
  k.replace(/[A-Z]/g, (m) => ' ' + m.toLowerCase()).replace(/^./, (m) => m.toUpperCase())
export function Parts({ p, patch, selected, onSelect, choices, director }) {
  const type = Object.hasOwn(parts, selected) ? selected : 'Cards'
  const e = p.studio.easy || {}
  const update = (diff) => patch({ easy: { ...e, ...diff } })
  return (
    <section className="stack partDesk">
      <small>Pick an element on the canvas or choose a component. Changes apply across screens.</small>
      <div className="partTabs">
        {Object.keys(parts).map((k) => (
          <button
            key={k}
            aria-pressed={type === k}
            onClick={() => {
              onSelect(k)
              const screen = {
                Cards: 'Overview',
                Charts: 'Overview',
                Scanner: 'Scanner',
                Tables: 'Reports',
                Forms: 'Students',
              }[k]
              if (choices.includes(screen)) director.show(screen)
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {type === 'Scanner' && (
        <div className="sampleLens" aria-hidden="true">
          <ScannerGuide e={e} />
        </div>
      )}
      {parts[type].map((k) => {
        const lim = limits[k]
        if (lim)
          return (
            <label key={k}>
              {words(k)} · {e[k] ?? lim[2]}
              {k === 'barWidth' ? '%' : ' px'}
              <input
                type="range"
                aria-label={words(k)}
                value={e[k] ?? lim[2]}
                min={lim[0]}
                max={lim[1]}
                onChange={(ev) => update({ [k]: +ev.target.value })}
              />
            </label>
          )
        const list = variants[k] || extras[k] || options[k]
        return (
          <Field
            key={k}
            label={words(k)}
            options={list}
            value={
              variants[k]
                ? list[e[k] || 0]
                : p.studio.edits[k] || p[k] || byId(p.studio.id)?.detail[k] || list[0]
            }
            onChange={(v) => (variants[k] ? update({ [k]: list.indexOf(v) }) : patch({ [k]: v }))}
          />
        )
      })}
      <button
        onClick={() => {
          const next = { ...e }
          parts[type].filter((k) => limits[k] || variants[k]).forEach((k) => delete next[k])
          patch({ easy: next })
        }}
      >
        Reset custom dimensions and accents
      </button>
    </section>
  )
}
export function ScannerGuide({ e }) {
  return (
    <span
      className="lensOutline"
      data-outline={e.frameShape || 0}
      style={{
        '--guideTone': ['white', '#70ffcd', '#ffcf6e'][e.frameTone || 0],
        '--guideWidth': (e.frameWidth || 3) + 'px',
      }}
    />
  )
}
