import React, { useState, useEffect } from 'react'
export function RefreshNotice({ blocked, service = navigator.serviceWorker }) {
  const [ready, set] = useState(false)
  useEffect(() => {
    if (!service) return
    let active = !!service.controller
    const change = () => {
      if (active) set(true)
      active = true
    }
    const check = () => {
      if (!document.hidden && navigator.onLine)
        service
          .getRegistration()
          .then((x) => x?.update())
          .catch(() => {})
    }
    service.addEventListener('controllerchange', change)
    const timer = setInterval(check, 3600000)
    return () => {
      clearInterval(timer)
      service.removeEventListener('controllerchange', change)
    }
  }, [service])
  return ready ? (
    <div role="status" className="card noprint row wrap">
      Update installed. It will open on your next visit.{' '}
      {!blocked && <button onClick={() => location.reload()}>Reload now</button>}
    </div>
  ) : null
}
