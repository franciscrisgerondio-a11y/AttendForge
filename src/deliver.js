import { validAddress } from './recipient.js'
import { gmail, prepareMail } from './gmail.js'

// A confirmed result travels with the next claim, keeping a batch within tracker request limits.
export async function deliver({
  call,
  brand,
  batch,
  students,
  token,
  retry,
  stop,
  update,
  wait = () => new Promise((done) => setTimeout(done, 900)),
  prepare = prepareMail,
  send = gmail,
}) {
  const members = new Map(students.map((x) => [x.id, x]))
  let previous, reason
  const key = batch.batch
  try {
    for (const target of batch.targets) {
      if (stop.current) break
      if (target.status !== (retry ? 'Failed' : 'Pending')) continue
      const student = target.student,
        x = members.get(student)
      const match = x && x.mailStamp === target.stamp && x.active && validAddress(x.contactEmail) && x.qr
      const raw = match ? await prepare(brand, x, batch.draft) : null
      if (stop.current) break
      const { ticket } = await call('claim', {
        batch: key,
        previous,
        student,
        retry,
        email: x?.contactEmail || '',
        qr: match ? x.qr : '',
        name: x?.name || '',
        g: x?.g || '',
      })
      previous = undefined
      if (!ticket) {
        update(student, 'Skipped')
        await wait()
        continue
      }
      const result = stop.current || !raw ? { status: 'Failed', stop: true } : await send(token, raw)
      previous = { ticket, student, status: result.status }
      update(student, result.status)
      if (result.reason) reason = result.reason
      if (result.stop) break
      await wait()
    }
  } finally {
    if (previous) await call('finish', { batch: key, previous })
  }
  return reason
}
