import React, { useState, useEffect } from 'react'
import { Search } from 'lucide-react'
import { Modal } from './ui.jsx'
const actions = {
  Students: 'members students roster import add qr cards groups',
  Reports: 'export attendance csv analytics',
  Settings: 'backup recycle restore policies statuses retention',
  Team: 'invite roles permissions',
  Scanner: 'camera scan qr barcode id check in',
  Sessions: 'open finalize checkout',
}
export function Finder({
  tr = (x) => x,
  nav,
  students,
  sessions,
  go,
  hosted,
  owner,
  can = () => false,
  hasSession,
}) {
  const resultsRef = React.useRef(null)
  const [q, set] = useState(''),
    [visible, toggle] = useState(false)
  useEffect(() => {
    const key = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key?.toLowerCase() === 'k' &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        toggle(true)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const trigger = (
    <button
      className="noprint toolSearch"
      aria-haspopup="dialog"
      aria-label={tr('Search everything')}
      title={tr('Search everything')}
      onClick={() => toggle(true)}
    >
      <Search aria-hidden="true" />
      <span>{tr('Search everything')}</span>
    </button>
  )
  if (!visible) return trigger
  const sections = {
    Students: owner ? ['Manage groups'] : [],
    Settings: [
      'Academic years & rollover',
      'Retention',
      'Custom attendance statuses',
      'Recycle Bin',
      'Automatic backups',
      ...(hosted ? ['Member & parent access', 'Public registration', 'Offline window'] : []),
    ],
    Activity: ['Before and after'],
    Reports: [
      'Report filters & columns',
      'My report layouts',
      'Daily attendance heatmap',
      'Chronic absence review',
      'Streaks & participant profiles',
      'Automatic daily summaries',
      ...(owner ? ['Import attendance history'] : []),
      ...(hosted && can('csv') && window.afHosted?.grant ? ['Google Sheets'] : []),
    ],
    Scanner: hasSession
      ? [
          'Kiosk mode',
          ...(hosted && owner ? ['Participant self check'] : []),
          ...(can('manual') ? ['School ID & barcode reader'] : []),
        ]
      : [],
    Sessions: can('sessions') ? ['Event with multiple checkpoints'] : [],
  }
  const results = [
    ...nav.map((x) => [tr(x), x, x + ' ' + (actions[x] || '')]),
    ...(q.trim()
      ? nav.flatMap((page) =>
          (sections[page] || []).map((section) => [section, page, tr(page), { section }]),
        )
      : []),
    ...(nav.includes('Students')
      ? students.map((x) => [x.name + ' · ' + x.id, 'Students', '', x.id])
      : []),
    ...sessions
      .map((x) => [x.name + ' · ' + x.day, x.closed ? 'Reports' : 'Scanner', '', x])
      .filter((x) => nav.includes(x[1])),
  ]
    .filter((x) => (x[0] + ' ' + x[2]).toLowerCase().includes(q.toLowerCase().trim()))
    .slice(0, 15)
  return (
    <>
      {trigger}
      <Modal
        variant="finderDialog"
        title={tr('Search everything')}
        close={() => {
          toggle(false)
          set('')
        }}
      >
        <div
          className="searchPanel stack"
          onKeyDown={(e) => {
            if (e.isComposing || e.nativeEvent.isComposing) return
            const items = [...e.currentTarget.querySelectorAll('input,button')]
            const i = items.indexOf(e.target)
            if (e.key === 'Enter' && i === 0) {
              e.preventDefault()
              items[1]?.click()
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus()
            }
          }}
        >
          <input
            type="search"
            autoComplete="off"
            data-initial-focus=""
            aria-label="Find a page, person or session"
            placeholder="Find a page, person or session"
            value={q}
            onChange={(e) => {
              resultsRef.current.scrollTop = 0
              set(e.target.value)
            }}
          />

          <div ref={resultsRef} className="searchResults">
            {results.map(([name, page, , data], i) => (
              <button
                key={i}
                aria-label={name}
                onClick={() => {
                  go(page, data)
                  toggle(false)
                  set('')
                }}
              >
                <span>{name}</span>
                {name !== tr(page) && <small>{tr(page)}</small>}
              </button>
            ))}
            {!results.length && <p role="status">{tr('No matches')}</p>}
          </div>
        </div>
      </Modal>
    </>
  )
}
