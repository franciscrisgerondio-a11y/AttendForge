// Each tab holds a private, receive-only connection. Only opaque revisions cross it.
// The current Firebase session still has to authorize every data read.
import { useEffect, useRef, useState } from 'react'
export function useUpdates(enabled, api, tid, revision, refresh, denied, page) {
  const refs = useRef()
  refs.current = { revision, refresh, denied, page }
  const [status, set] = useState('Connecting')
  useEffect(() => {
    if (!enabled) return
    let stopped = false,
      gen = 0,
      ws,
      backoff = 0,
      retry,
      deadline,
      queued,
      pending,
      checking
    const visible = () => !document.hidden && navigator.onLine
    let scansOnly = true
    function flush() {
      queued = undefined
      if (stopped || !visible() || !pending) return
      // The initial state may land between watch and this callback. A revision
      // already on screen must not turn the next scan into a full reload.
      if (pending === refs.current.revision) {
        scansOnly = true
        return
      }
      if (refs.current.refresh(scansOnly) === false) queued = setTimeout(flush, 450)
      else scansOnly = true
    }
    function signal(key, scan = false) {
      if (pending === refs.current.revision) scansOnly = true
      if (key !== refs.current.revision && !scan) scansOnly = false
      pending = key
      if (!queued && key !== refs.current.revision) queued = setTimeout(flush, scan ? 1000 : 350)
    }
    function reset() {
      gen++
      clearTimeout(retry)
      clearTimeout(deadline)
      clearTimeout(checking)
      if (ws) {
        ws.onclose = null
        ws.close()
        ws = null
      }
    }
    function later() {
      reset()
      if (!visible() || stopped) return
      set('Periodic sync')
      retry = setTimeout(
        connect,
        Math.min(30000, 2000 * 2 ** Math.min(4, backoff++)) + Math.random() * 500,
      )
    }
    async function connect() {
      reset()
      if (!visible() || stopped) {
        set('Offline')
        return
      }
      const mine = gen
      try {
        const { ticket, revision } = await api({ action: 'watch' })
        if (mine !== gen) return
        signal(revision)
        ws = new WebSocket(
          (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api?live=' + tid,
          ['af1', ticket],
        )
        deadline = setTimeout(later, 10000)
        ws.onmessage = (e) => {
          if (mine !== gen) return
          clearTimeout(deadline)
          backoff = 0
          set('Live')
          if (
            e.data.startsWith('scan:') &&
            ['Students', 'Team', 'Settings', 'Scanner', 'Sessions'].includes(refs.current.page)
          )
            return
          signal(e.data.replace(/^scan:/, ''), e.data.startsWith('scan:'))
        }
        // Periodically re-authorize even when a browser silently drops the connection.
        checking = setTimeout(connect, 240000)
        ws.onclose = (e) => {
          if (mine !== gen) return
          if (e.code === 4001) {
            set('Checking access')
            connect()
          } else later()
        }
      } catch (e) {
        if (mine !== gen) return
        if (/unpublished|unavailable|revoked|no active assignment|sign in again/i.test(e.message)) {
          reset()
          set('Access changed')
          refs.current.denied(e.message)
          return
        }
        later()
      }
    }
    const resume = () => {
      backoff = 0
      connect()
    }
    for (const k of ['online', 'offline', 'pageshow']) window.addEventListener(k, resume)
    document.addEventListener('visibilitychange', resume)
    connect()
    return () => {
      stopped = true
      reset()
      clearTimeout(queued)
      for (const k of ['online', 'offline', 'pageshow']) window.removeEventListener(k, resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [enabled, api, tid])
  return status
}
