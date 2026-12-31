import React, { useState, useEffect } from 'react'
export function Inbox({ state, connection, message, tr = (x) => x, go }) {
  const [open, O] = useState(false),
    [log, L] = useState([])
  useEffect(() => {
    if (message) L((l) => [message, ...l.filter((x) => x !== message)].slice(0, 10))
  }, [message])
  const todo = [
    ['Registration requests', state.applicants],
    ['Excuses', state.excuses],
    ['Delayed attendance', state.delayed],
  ].filter(([, v]) => v?.length)
  return (
    <details onToggle={(e) => O(e.currentTarget.open)}>
      <summary>
        {tr('Notifications')} · {log.length + todo.length + (connection?.count ? 1 : 0)}
      </summary>
      {connection?.count > 0 && <p>{connection.count} changes waiting to sync</p>}
      {todo.map(([title, items]) => (
        <button key={title} onClick={() => go('Settings')}>
          {title} · {items.length}
        </button>
      ))}
      {open && log.map((x) => <p key={x}>{x}</p>)}
      {log.length ? (
        <button onClick={() => L([])}>Clear recent messages</button>
      ) : (
        <small>No recent messages</small>
      )}
    </details>
  )
}
