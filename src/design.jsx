import React, { useEffect, useState } from 'react'
import { Field, Toggle } from './ui.jsx'
import { id } from './model.js'
import { readable } from './theme-engine.js'
import { useCode } from './qr-render.js'
import { codeDefaults, codeSettings } from './qr-style.js'
import { unitPaths, expandUnit } from './policy.js'

export function Week({ days, set }) {
  return (
    <div className="row days">
      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d, i) => (
        <button
          key={d}
          aria-pressed={days.includes(i)}
          className={days.includes(i) ? 'chosen' : ''}
          onClick={() => set(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}
        >
          {d}
        </button>
      ))}
    </div>
  )
}
export function PolicyEditor({ p, set }) {
  const f = (k, label, type = 'text', extra = {}) => (
    <Field label={label} type={type} value={p[k]} onChange={(v) => set({ [k]: v })} {...extra} />
  )
  const n = (k, label, max = 1440) => f(k, label, 'number', { min: 0, max })
  const flag = (k, label) => (
    <Toggle value={p[k]} onChange={(v) => set({ [k]: v })}>
      {label}
    </Toggle>
  )
  function repeat(key, create, button, body) {
    const all = p[key]
    return (
      <>
        {all.map((item, i) => {
          const change = (v) => set({ [key]: all.map((x, index) => (index === i ? { ...x, ...v } : x)) })
          return (
            <fieldset key={item.id}>
              <legend>
                {button} {i + 1}
              </legend>
              {body(item, change)}
              <button className="danger" onClick={() => set({ [key]: all.filter((x) => x !== item) })}>
                Remove {button.toLowerCase()}
              </button>
            </fieldset>
          )
        })}
        <button onClick={() => set({ [key]: [...all, { id: id(), ...create }] })}>
          + Add {button.toLowerCase()}
        </button>
      </>
    )
  }
  return (
    <div className="settingsList">
      <details>
        <summary>Academic year & organization</summary>
        <div className="stack">
          {f('year', 'Academic year', 'text', { placeholder: '2026–2027' })}
          <small>
            Assign groups to a campus, department or grade. Use / between levels. You can select whole
            branches when inviting staff.
          </small>
          {p.groups.map((g, i) => (
            <Field
              key={i}
              label={g + ' · organizational path'}
              placeholder="Main / Science / Grade 10"
              value={p.units[g] || ''}
              onChange={(v) => set({ units: { ...p.units, [g]: v.replace(/\s*\/\s*/g, '/') } })}
            />
          ))}
        </div>
      </details>
      <details>
        <summary>Recurring sessions & closures</summary>
        <div className="stack">
          <small>
            The schedule runs every 15 minutes in your institution’s time zone. Open before class and
            allow time to sync queued scans.
          </small>
          {repeat(
            'schedules',
            {
              name: '',
              g: p.groups[0],
              start: p.start,
              end: p.end,
              days: p.days,
              grace: p.grace,
              checkout: p.checkout,
              lead: 30,
              from: '',
              to: '',
            },
            'Schedule',
            (s, u) => (
              <>
                <Field label="Session name" value={s.name} onChange={(name) => u({ name })} />
                <Field label="Group" options={p.groups} value={s.g} onChange={(g) => u({ g })} />
                <Week days={s.days} set={(days) => u({ days })} />
                <div className="pair">
                  {[
                    ['start', 'Starts', 'time'],
                    ['end', 'Ends', 'time'],
                    ['lead', 'Open early (min)', 'number'],
                    ['grace', 'Grace (min)', 'number'],
                    ['from', 'First date', 'date'],
                    ['to', 'Last date', 'date'],
                  ].map(([key, label, type]) => (
                    <Field
                      key={key}
                      type={type}
                      value={s[key]}
                      label={label}
                      onChange={(v) => u({ [key]: v })}
                    />
                  ))}
                </div>
                <Toggle value={s.checkout} onChange={(checkout) => u({ checkout })}>
                  Track departures
                </Toggle>
              </>
            ),
          )}
          {flag('autoClose', 'Automatically close after cutoff')}
          {p.autoClose && n('closeDelay', 'Allow late synchronization (minutes)')}
          {f('annual', 'Yearly holidays · MM-DD', 'text', { placeholder: '01-01, 12-25' })}
          {f('halfDates', 'Half days · YYYY-MM-DD', 'text', { placeholder: '2026-12-24' })}
          {f('halfEnd', 'Half-day cutoff', 'time')}
        </div>
      </details>
      <details>
        <summary>Attendance rules & credit</summary>
        <div className="stack">
          <small>
            Set a rule to 0 to turn it off. The first arrival sets lateness. A short stay takes
            precedence over early departure. Credits are averaged over eligible records.
          </small>
          {f('formula', 'Check-out credit formula', 'text', {
            options: ['Status credit', 'Time present', 'Lower of time and status'],
          })}
          {p.formula !== 'Status credit' && (
            <small>
              Completed visit minutes divided by scheduled minutes, capped at 100%. An unfinished visit
              counts only after closure and earns no additional minutes. Custom statuses override time.
              Sessions without checkout use status credit.
            </small>
          )}
          {flag('repeat', 'Allow multiple visits in check-out sessions')}
          {n('lateHalf', 'Classify as half day after (minutes late)')}
          {n('minDuration', 'Minimum total stay (minutes)')}
          {n('early', 'Early departure threshold (minutes)')}
          <div className="pair">
            {n('creditLate', 'Late credit %', 100)}
            {n('creditHalf', 'Half-day credit %', 100)}
            {n('creditEarly', 'Early exit credit %', 100)}
          </div>
          {repeat('statuses', { name: '', credit: 100, exclude: false }, 'Status', (x, u) => (
            <>
              <Field label="Custom status" value={x.name} onChange={(name) => u({ name })} />
              <Toggle value={x.exclude} onChange={(exclude) => u({ exclude })}>
                Exclude from rate
              </Toggle>
              {!x.exclude && (
                <Field
                  label="Credit %"
                  type="number"
                  min={0}
                  max={100}
                  value={x.credit}
                  onChange={(credit) => u({ credit })}
                />
              )}
            </>
          ))}
          <small>
            Staff can apply custom statuses through an audited correction. Each session preserves its own
            credit rules.
          </small>
        </div>
      </details>
      <details>
        <summary>Student fields & privacy</summary>
        <div className="stack">
          {repeat('fields', { name: '', type: 'Text', required: false }, 'Field', (x, u) => (
            <>
              <Field label="Field name" value={x.name} onChange={(name) => u({ name })} />
              <Field
                label="Data type"
                options={['Text', 'Number', 'Date', 'Email']}
                value={x.type}
                onChange={(type) => u({ type })}
              />
              <Toggle value={x.required} onChange={(required) => u({ required })}>
                Required
              </Toggle>
            </>
          ))}
          {n('qrDays', 'QR validity in days · 0 never expires', 3660)}
          {flag('autoBackup', 'Create daily cloud recovery points')}
          <Toggle value={p.retain > 0} onChange={(yes) => set({ retain: yes ? 365 : 0 })}>
            Automatically delete old attendance
          </Toggle>
          {!!p.retain && (
            <>
              <div className="note warn">
                Closed sessions and audit entries older than this limit are permanently deleted in
                batches. Confirm institutional retention obligations before publishing. Backups must be
                managed separately.
              </div>
              {n('retain', 'Retention in days · minimum 30', 7300)}
            </>
          )}
        </div>
      </details>
    </div>
  )
}
export function Badge({ p, record }) {
  const c = p.card
  const header = (
    <div className="row">
      {p.logo && c.headerLogo !== false && (
        <img src={p.logo} style={{ maxWidth: 36, maxHeight: 36 }} alt="" />
      )}
      <strong>{p.school || 'Westbridge Academy'}</strong>
    </div>
  )
  const text = (
    <div className="idtext">
      <strong>{record.name}</strong>
      <small>
        {[c.group && record.g !== 'Everyone' && record.g, c.number && record.id]
          .filter(Boolean)
          .join(' · ')}
      </small>
      {c.caption && <small>{c.caption}</small>}
    </div>
  )
  const portrait = <img width={c.qr} height={c.qr} src={record.url} alt={'QR for ' + record.id} />
  return (
    <div
      className={'pass ' + (c.landscape ? 'land' : '') + ' ' + c.frame}
      style={{
        '--accent': 'var(--pick-pass-accent,' + p.brand + ')',
        textAlign: c.align,
        background:
          c.frame === 'Soft'
            ? 'var(--pick-pass, color-mix(in srgb, var(--accent) 6%, white))'
            : 'var(--pick-pass, #fff)',
        color: 'var(--pick-pass-title, #152240)',
        borderColor: 'var(--pick-pass-border, #d5dce6)',
        borderTopColor: c.frame === 'Accent' ? 'var(--accent)' : 'var(--pick-pass-border, #d5dce6)',
      }}
    >
      {header}
      <div className="idbody">
        {c.top ? text : portrait}
        {c.top ? portrait : text}
      </div>
    </div>
  )
}
export function CardDesigner({ p, set, expanded = false }) {
  const c = { ...codeDefaults, ...p.card },
    upd = (o) => set({ card: { ...c, ...o } })
  const [actual, onSize] = React.useState(null)
  const url = useCode('AF1-00000000-0000-0000-0000-000000000000', p.card, p.logo, onSize)
  const opts = (label, key, options) => (
    <Field label={label} options={options} value={c[key]} onChange={(v) => upd({ [key]: v })} />
  )
  return (
    <details className="cardDesigner qrDesigner" open={expanded || undefined}>
      <summary>Design QR identification cards</summary>
      <div className="stack">
        {!expanded && (
          <div
            className="cardview"
            style={(p.appearance?.screens?.Students || p.appearance?.base)?.vars}
          >
            <Badge p={p} record={{ id: 'S-101', name: 'Mia Santos', g: p.groups[0], url }} />
          </div>
        )}
        <h3>QR appearance</h3>
        <button
          type="button"
          className="primary"
          onClick={() =>
            upd({
              ink: readable(p.brand, '#ffffff', 5.5),
              eyes: readable(p.studio?.secondary || p.brand, '#ffffff', 5.5),
              paperColor: '#ffffff',
              center: !!p.logo,
              headerLogo: false,
            })
          }
        >
          Use my branding
        </button>
        {p.logo ? (
          <>
            <label>
              <input
                type="checkbox"
                checked={c.center}
                onChange={(e) => upd({ center: e.target.checked, headerLogo: false })}
              />{' '}
              Logo in the center
            </label>
            {c.center && (
              <>
                {opts('Logo shape', 'logoShape', ['Circle', 'Rounded', 'Square'])}
                <label className="stack">
                  Logo size · {c.logoSize}%
                  <input
                    type="range"
                    aria-label="Logo size"
                    min="5"
                    max="40"
                    step="1"
                    value={c.logoSize}
                    onChange={(e) => upd({ logoSize: +e.target.value })}
                  />
                </label>
                <small role="status">
                  {actual === null
                    ? 'Checking preview…'
                    : actual === 0
                      ? 'Preview uses a plain QR for readability.'
                      : actual < c.logoSize
                        ? 'Preview reduced to ' + actual + '% to keep it scannable.'
                        : 'Preview passes at ' + actual + '%.'}{' '}
                  Each code is tested separately. Test a printed sample before sharing.
                </small>
              </>
            )}
            <label>
              <input
                type="checkbox"
                checked={c.headerLogo}
                onChange={(e) => upd({ headerLogo: e.target.checked })}
              />{' '}
              Show logo in card header
            </label>
          </>
        ) : (
          <small>Upload a logo under Brand to place it in your QR code.</small>
        )}
        <div className="codePresets">
          {[
            ['Classic', '#111827', '#111827', '#ffffff', 'Square'],
            ['Lagoon', '#004942', '#003553', '#eefdf9', 'Rounded'],
            ['Iris', '#462274', '#172353', '#fcf7ff', 'Dots'],
            ['Rust', '#802a11', '#482219', '#fff8ee', 'Rounded'],
          ].map(([label, ink, eyes, paperColor, pattern]) => (
            <button
              key={label}
              onClick={() => upd({ ink, eyes, paperColor, pattern })}
              aria-pressed={
                ink === c.ink && eyes === c.eyes && paperColor === c.paperColor && pattern === c.pattern
              }
            >
              <i style={{ background: ink, borderColor: paperColor }} />
              {label}
            </button>
          ))}
        </div>
        {opts('QR pattern', 'pattern', ['Square', 'Rounded', 'Dots'])}
        <div className="codeColors">
          {[
            ['ink', 'Ink'],
            ['eyes', 'Corners'],
            ['paperColor', 'Background'],
          ].map(([k, name]) => (
            <label key={k}>
              {name}
              <input
                aria-label={'QR ' + name}
                type="color"
                value={c[k]}
                onChange={(e) => upd({ [k]: e.target.value })}
              />
              <small>{c[k]}</small>
            </label>
          ))}
        </div>
        <small>
          Contrast {codeSettings(c)?.contrast.toFixed(1)}:1 · Keep the light margin clear. Styling does
          not replace issued codes.
        </small>
        <h3>Printed card</h3>
        <Field
          label="Orientation"
          options={['Portrait', 'Landscape']}
          value={c.landscape ? 'Landscape' : 'Portrait'}
          onChange={(v) => upd({ landscape: v === 'Landscape' })}
        />
        <div className="pair">
          {opts('Paper', 'paper', ['A4', 'Letter'])}
          {opts('Frame', 'frame', ['Accent', 'Outline', 'Soft'])}
          {opts('Alignment', 'align', ['center', 'left', 'right'])}
        </div>
        <Field
          type="range"
          label={'QR size · ' + c.qr + ' px'}
          min={110}
          max={200}
          value={c.qr}
          onChange={(qr) => upd({ qr: +qr })}
        />
        {Object.entries({ number: 'Student number', group: 'Group', top: 'Name before QR' }).map(
          ([k, l]) => (
            <Toggle key={k} value={c[k]} onChange={(v) => upd({ [k]: v })}>
              {l}
            </Toggle>
          ),
        )}
        <Field
          label="Card caption"
          maxLength={60}
          value={c.caption}
          onChange={(caption) => upd({ caption })}
        />
      </div>
    </details>
  )
}
export function UnitPicker({ state, onSelect }) {
  const paths = unitPaths(state)
  return paths.length ? (
    <Field
      label="Select an organizational branch"
      options={[{ value: '', label: 'Choose a campus or department' }, ...paths]}
      value=""
      onChange={(v) => {
        if (v) onSelect(expandUnit(state, v))
      }}
      help="Applies to the current group list. Review assignments after changes."
    />
  ) : null
}
