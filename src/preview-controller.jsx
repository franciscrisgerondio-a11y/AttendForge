import React, { useState, useEffect } from 'react'
import { screens } from './themes.js'
import { sections, available } from './model.js'
import { impact, scenes } from './screen-registry.js'
import { Welcome, SetupFailure, Startup } from './welcome.jsx'
import { useAppearance } from './appearance.js'
import { Entry, Logo, Tracker, shellClass, brandStyle, screenProject } from './tracker.jsx'
import { CameraTest } from './quick.jsx'
import { Badge } from './design.jsx'
import { useCode } from './qr-render.js'
import { Field } from './ui.jsx'
const modes = [
  'Automatic',
  'Pinned',
  'Interactive',
  'Before and after',
  'Affected screens',
  'Component',
  'Animation',
  'Multi-device',
]
const blank = { view: 'Overview', mode: 'Automatic', scenario: 'Normal', list: [], serial: 0, key: '' }
export function useDirector(p, step, rid) {
  const [d, set] = useState(blank)
  useEffect(() => set(blank), [step, p.id, rid])
  const move = (diff) =>
    set((prev) => ({ ...prev, replayKind: undefined, ...diff, serial: prev.serial + 1 }))
  const show = (view) =>
    move({ view, scenario: 'Normal', mode: d.mode === 'Affected screens' ? 'Automatic' : d.mode })
  const change = (next, hint) => {
    const info = impact(p, next, hint)
    const pinned = ['Pinned', 'Interactive'].includes(d.mode)
    move({
      ...info,
      ...(hint?.key?.startsWith('fx/') ? { replayKind: info.key, replay: Date.now() } : {}),
      before: p,
      ...(pinned || (!info.list.length && !hint?.screen) ? { view: d.view, scenario: d.scenario } : {}),
    })
  }
  const role = p.roles.find((x) => x.id === rid)
  const permitted = (v) =>
    rid === 'owner' ||
    (v === 'Offline scanner'
      ? !!role?.perm.includes('offline')
      : !sections.includes(v) || (!!role && available(role).includes(v)))
  const view = permitted(d.view) ? d.view : (role && available(role)[0]) || 'Sign in'
  return {
    ...d,
    view,
    scenario: view === d.view ? d.scenario : 'Normal',
    show,
    move,
    change,
    permitted,
    step,
  }
}
export function Tools({ d, device, resize }) {
  const [more, open] = useState(false)
  return (
    <div className="direction">
      <div className="directorRow">
        <select aria-label="Preview screen" value={d.view} onChange={(e) => d.show(e.target.value)}>
          {screens.map((v) => (
            <option key={v} value={v} disabled={!d.permitted(v)}>
              {v === 'Students' ? 'Members' : v}
            </option>
          ))}
        </select>
        <select
          aria-label="Preview mode"
          value={d.mode}
          onChange={(e) => d.move({ mode: e.target.value })}
        >
          {modes.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button aria-expanded={more} onClick={() => open(!more)}>
          Simulate
        </button>
      </div>
      {more && (
        <div className="directorRow">
          <select
            aria-label="Sample state"
            value={d.scenario}
            onChange={(e) => d.move({ scenario: e.target.value, view: scenes[e.target.value] })}
          >
            {Object.entries(scenes).map(([k, v]) => (
              <option key={k} value={k} disabled={!d.permitted(v)}>
                {k === 'Student form' ? 'Member form' : k}
              </option>
            ))}
          </select>
          <button onClick={() => d.move({ replay: Date.now(), replayKind: d.replayKind })}>
            Replay
          </button>
        </div>
      )}
    </div>
  )
}
export function Affected({ d }) {
  return (
    <div className="impactBar">
      <button
        onClick={() =>
          d.move({ mode: d.mode === 'Affected screens' ? 'Automatic' : 'Affected screens' })
        }
      >
        Affected screens · {d.list.length}
      </button>
      <div>
        {d.list.map((v) => (
          <button
            key={v}
            disabled={!d.permitted(v)}
            aria-pressed={d.view === v}
            onClick={() => d.show(v)}
          >
            {v}
          </button>
        ))}
        {!d.list.length && (
          <small>{d.before ? 'No visible change in this mode' : 'Edit a design to see changes'}</small>
        )}
      </div>
    </div>
  )
}
function Pass({ p }) {
  const url = useCode('AF1-00000000-0000-0000-0000-000000000000', p.card, p.logo)
  return (
    <div className="card sampleDialog">
      <h2>QR card</h2>
      {url && <Badge p={p} record={{ name: 'Mia Santos', id: 'S-101', g: p.groups[0], url }} />}
    </div>
  )
}
function SampleState({ p, scene }) {
  if (scene === 'QR card') return <Pass p={p} />
  if (scene === 'Student form')
    return (
      <div className="card sampleDialog stack">
        <h2>Add member</h2>
        <Field label="Member name" value="Mia Santos" onChange={() => {}} />
        <Field label="Group" value={p.groups[0]} options={p.groups} onChange={() => {}} />
        <button className="primary">Save sample</button>
      </div>
    )
  if (scene === 'Buttons')
    return (
      <div className="card row wrap">
        <button className="primary">Primary</button>
        <button>Secondary</button>
        <button disabled>Disabled</button>
      </div>
    )
  if (scene === 'Status examples') {
    const all = p.appearance.screens.Reports || p.appearance.base
    return (
      <div className="card row wrap">
        {[
          'Present',
          'Late',
          'Absent',
          'Excused',
          'Half day',
          'Early departure',
          'Pending',
          ...p.statuses.map((s) => s.name),
        ].map((st) => {
          const pair = Object.hasOwn(all.status, st) ? all.status[st] : null
          return (
            <span key={st} className="chip" style={pair ? { background: pair[0], color: pair[1] } : {}}>
              {st}
            </span>
          )
        })}
      </div>
    )
  }
  const result = {
    'Successful scan': '✓ Mia Santos · Present',
    'Duplicate scan': 'Already recorded · Mia Santos',
    'Invalid QR': 'Unrecognized QR code',
    'Expired QR': 'This QR code has expired',
    'Sync pending': '3 scans awaiting sync',
    'Successful export': 'Attendance.csv saved',
    Notification: 'A new session is available.',
  }[scene]
  if (!result) return null
  const error = ['Invalid QR', 'Expired QR'].includes(scene),
    ok = scene.startsWith('Successful')
  return (
    <div
      className={
        'note ' +
        (scene === 'Sync pending' ? 'scanStatus' : scene === 'Successful scan' ? 'scanReceipt' : '')
      }
      role={error ? 'alert' : 'status'}
      data-result={error ? 'error' : ok ? 'success' : undefined}
    >
      {result}
    </div>
  )
}
const locked = async () => ({ locked: true })
function ComponentFrame({ p, view, children }) {
  const project = screenProject(p, view)
  const vis = useAppearance(project, view, brandStyle(project))
  return (
    <div className={shellClass(project) + ' componentFrame'} {...vis}>
      <main>{children}</main>
    </div>
  )
}
function Scene({ p, d, api, exit }) {
  const v = d?.view
  if (!v) return <Tracker p={p} preview api={api} logout={exit} />
  if (!d.permitted(v))
    return <p className="note">This role cannot open {v}. Choose another preview role.</p>
  if (v === 'Sign in') return <Welcome p={p} />
  if (v === 'Error')
    return d.scenario === 'Permission denied' ? (
      <Welcome p={p} error="This account does not have access." />
    ) : (
      <SetupFailure p={p} preview />
    )
  if (v === 'Loading') return <Startup p={p} />
  if (v === 'Activation')
    return (
      <div inert>
        <Tracker p={p} api={locked} preview logout={exit} />
      </div>
    )
  if (v === 'Offline scanner')
    return (
      <Entry p={p} screen={v}>
        <div className="card stack">
          <Logo p={p} />
          <CameraTest />
        </div>
      </Entry>
    )
  if (d.mode === 'Component' || d.mode === 'Animation') {
    const scene = d.scenario === 'Normal' ? (d.mode === 'Component' ? 'Buttons' : 'Normal') : d.scenario
    if (
      [
        'Buttons',
        'Student form',
        'QR card',
        'Status examples',
        'Notification',
        'Successful scan',
        'Invalid QR',
        'Expired QR',
        'Successful export',
      ].includes(scene)
    )
      return (
        <ComponentFrame p={p} view={v}>
          <SampleState p={p} scene={scene} />
        </ComponentFrame>
      )
  }
  return (
    <Tracker
      p={p}
      preview
      api={api}
      logout={exit}
      request={{ ...d, sample: <SampleState p={p} scene={d.scenario} /> }}
      onNavigate={d.show}
    />
  )
}
export function PreviewScene({ p, d, api, exit }) {
  if (d?.scenario === 'Long names')
    p = {
      ...p,
      school: 'International School for Environmental Science, Mathematics and Creative Technology',
      title: 'Community attendance and member registration',
    }
  return <Scene p={{ ...p, replay: d?.replay, replayKind: d?.replayKind }} d={d} api={api} exit={exit} />
}
export function Comparison({ Sample, p, rid, d, device, exit }) {
  const [offset, set] = useState(0)
  useEffect(() => set(0), [d.list, d.mode])
  const all = d.mode === 'Affected screens'
  const items = all
    ? d.list.filter(d.permitted).map((view) => ({ view, label: view }))
    : d.mode === 'Multi-device'
      ? ['Desktop', 'Tablet', 'Phone'].map((label, i) => ({ device: i, label }))
      : d.before
        ? [
            { p: d.before, label: 'Before' },
            { p, label: 'After' },
          ]
        : []
  return (
    <div className="compareStage">
      {!items.length && <p className="note">Make a visible edit to compare the result.</p>}
      {all && items.length > 3 && (
        <div className="row wrap">
          <button disabled={!offset} onClick={() => set(offset - 3)}>
            Previous
          </button>
          <small>
            {offset + 1}–{Math.min(offset + 3, items.length)} of {items.length}
          </small>
          <button disabled={offset + 3 >= items.length} onClick={() => set(offset + 3)}>
            Next
          </button>
        </div>
      )}
      <div className="compareFrames">
        {items.slice(offset, offset + 3).map((it) => (
          <div className="frame" key={it.label}>
            <button
              onClick={() => {
                if (it.device != null) d.device(it.label)
                d.move({
                  mode: 'Automatic',
                  view: it.view || d.view,
                  scenario: it.view && it.view !== d.view ? 'Normal' : d.scenario,
                })
              }}
            >
              {it.label} ↗
            </button>
            <div className="stillPreview" inert>
              <Sample
                p={it.p || p}
                device={it.device ?? device}
                fixed
                rid={rid}
                exit={exit}
                d={{
                  ...d,
                  view: it.view || d.view,
                  scenario: it.view && it.view !== d.view ? 'Normal' : d.scenario,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
