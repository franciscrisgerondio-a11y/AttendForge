import { draftDefault } from '../src/qr-letter.js'
import { DatabaseSync } from 'node:sqlite'
import { schema } from '../cloud/engine.js'
import { qrMail, mailSchema } from '../cloud/qr-mail.js'
export function fixture(n = 4) {
  const db = new DatabaseSync(':memory:')
  const q = (s, ...a) => db.prepare(s).all(...a)
  for (const sql of [...schema, ...mailSchema]) q(sql)
  const students = Array.from({ length: n }, (_, i) => {
    const x = {
      id: String(i),
      name: 'Member ' + i,
      active: 1,
      qr: 'AF1-' + crypto.randomUUID(),
      g: 'A',
      mailStamp: i.toString(16).toUpperCase().padStart(32, '0'),
      contactEmail: i + '@example.org',
    }
    q('INSERT INTO students VALUES(?,?,?,?,1)', x.id, x.name, x.g, x.qr)
    q('INSERT INTO qr_contacts VALUES(?,?,?,?)', x.id, x.contactEmail, x.contactEmail, x.mailStamp)
    return x
  })
  const call = (op, b) => qrMail(q, true, { op, ...b })
  call('start', { draft: draftDefault, targets: students.map((x) => [x.id, x.mailStamp]) })
  const batch = call('load').batches[0]
  return {
    call,
    batch,
    students,
    q,
    wait: async () => {},
    stop: { current: false },
    prepare: async (p, x) => x.id,
    update: () => {},
  }
}
