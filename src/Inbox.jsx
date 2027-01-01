import { Bell } from 'lucide-react'
import React, { useState, useEffect } from 'react'
export function Inbox({ state, connection, message, tr = (x) => x, go }) {
  const [open, O] = useState(false),
    [log, L] = useState([])
  useEffect(() => {
    if (message) L((l) => [message, ...l.filter((x) => x !== message)].slice(0, 10))
  }, [message])
  const todo = [
    ['Registration requests', state.applicants, 'Public registration'],
    ['Excuses', state.excuses, 'Student & parent access'],
    ['Delayed attendance', state.delayed, 'Offline window'],
  ].filter(([, v]) => v?.length)
  const count = log.length + todo.reduce((n, [, list]) => n + list.length, 0) + (connection?.count || 0)
  return (
    <details
      className="toolInbox"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.currentTarget.open = false
          e.currentTarget.querySelector('summary').focus()
        }
      }}
      onToggle={(e) => O(e.currentTarget.open)}
    >
      <summary aria-label={tr('Notifications') + ' · ' + count} title={tr('Notifications')}>
        <Bell aria-hidden="true" />
        <span>{tr('Notifications')}</span>
        {count > 0 && <b>{count > 99 ? '99+' : count}</b>}
      </summary>
      <div className="stack">
        {connection?.count > 0 && <p>{connection.count} changes waiting to sync</p>}
        {todo.map(([title, items, section]) => (
          <button
            key={title}
            onClick={(e) => {
              e.currentTarget.closest('details').open = false
              go('Settings', { section })
            }}
          >
            {title} · {items.length}
          </button>
        ))}
        {open && log.map((x) => <p key={x}>{x}</p>)}
        {log.length ? (
          <button onClick={() => L([])}>Clear recent messages</button>
        ) : (
          !count && <small>No recent messages</small>
        )}
      </div>
    </details>
  )
}
