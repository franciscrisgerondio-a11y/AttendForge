import { scanTiming } from './scan-feedback.js'
// Keep each person's events ordered. Stop on uncertain delivery, preserving the same receipt IDs.
export async function drainQueue(box, send, persist, connected = () => true) {
  const pending = [],
    blocked = new Set()
  for (let i = 0; i < box.q.length; i++) {
    const item = box.q[i]
    if (!connected()) {
      pending.push(...box.q.slice(i))
      break
    }
    if (blocked.has(item.value)) pending.push({ ...item, error: 'Resolve the earlier scan first.' })
    else {
      try {
        const sent = performance.now()
        await send({
          action: 'scan',
          sid: box.s.id,
          value: item.value,
          out: item.out,
          device: item.device,
          event: item.event,
        })
        scanTiming('replayAck', sent)
      } catch (e) {
        if (!e.rejected) {
          pending.push(
            { ...item, error: 'Sync interrupted. Reconnect or sign in and retry.' },
            ...box.q.slice(i + 1),
          )
          break
        }
        blocked.add(item.value)
        pending.push({ ...item, error: e.message })
      }
    }
    if ((i + 1) % 25 === 0 && i + 1 < box.q.length)
      await persist({ ...box, q: [...pending, ...box.q.slice(i + 1)] })
  }
  await persist({ ...box, q: pending })
  return pending.length
}
