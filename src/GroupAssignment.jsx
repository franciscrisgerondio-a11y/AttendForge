import React, { useState } from 'react'
import { Field, Modal, Toggle } from './ui.jsx'
import { askUser } from './ask.js'

// Keep membership edits separate from attendance and QR credentials.
export function GroupAssignment({ people, groups, none = '', limit = Infinity, save, busy }) {
  const [visible, show] = useState(false)
  if (!people.length || !groups.some((g) => g !== none)) return null
  return (
    <>
      <button onClick={() => show(true)}>Assign groups</button>
      {visible && <Picker {...{ people, groups, none, limit, save, busy }} close={() => show(false)} />}
    </>
  )
}
function Picker({ people, groups, none, limit, save, busy, close }) {
  const [query, Q] = useState(''),
    [ungrouped, U] = useState(false),
    [choice, D] = useState(''),
    [picked, P] = useState(new Set()),
    [count, C] = useState(50)
  const destination = choice ? choice.slice(1) : undefined
  const current = (x) => x.g ?? x.group ?? none
  const matches = people.filter(
    (x) =>
      (!ungrouped || current(x) === none) &&
      [x.name, x.id, current(x)].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  const selected = people.filter((x) => picked.has(x.id))
  const changed = selected.filter((x) => choice && current(x) !== destination)
  const options = groups.map((g) => ({ label: g === none ? 'No group' : g, value: 'g' + g }))
  return (
    <Modal title="Assign groups" close={close}>
      <div className="stack">
        <Field
          label="Move selected members to"
          value={choice}
          options={[{ label: 'Choose a group', value: '' }, ...options]}
          onChange={D}
        />
        <Field label="Find members" value={query} type="search" onChange={Q} />
        <Toggle value={ungrouped} onChange={U}>
          Only members without a group
        </Toggle>
        <div className="row wrap">
          <button
            disabled={!matches.length}
            onClick={() => P(new Set(matches.slice(0, limit).map((x) => x.id)))}
          >
            {matches.length > limit ? 'Select first ' + limit : 'Select all matching'}
          </button>
          <button disabled={!picked.size} onClick={() => P(new Set())}>
            Clear selection
          </button>
        </div>
        <div className="memberChoices">
          {matches.slice(0, count).map((x) => (
            <Toggle
              key={x.id}
              value={picked.has(x.id)}
              disabled={!picked.has(x.id) && picked.size >= limit}
              onChange={(on) => {
                const next = new Set(picked)
                if (on) next.add(x.id)
                else next.delete(x.id)
                P(next)
              }}
            >
              <b>{x.name || x.id}</b>
              <small>
                {x.id} · {current(x) === none ? 'No group' : current(x)}
              </small>
            </Toggle>
          ))}
          {!matches.length && <p>No matching members.</p>}
          {count < matches.length && <button onClick={() => C(count + 50)}>Show more</button>}
        </div>
        <small role="status">
          {selected.length} selected · {changed.length} to move. Previous attendance stays unchanged.
        </small>
        <button
          className="primary"
          disabled={busy || !choice || !changed.length || !groups.includes(destination)}
          onClick={async () => {
            if (
              await askUser.confirm(
                'Move ' +
                  changed.length +
                  ' to ' +
                  (destination === none ? 'No group' : destination) +
                  '?',
              )
            ) {
              close()
              save(changed, destination)
            }
          }}
        >
          Apply group
        </button>
      </div>
    </Modal>
  )
}
