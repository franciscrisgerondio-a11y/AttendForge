import { check, id } from '../src/model.js'
import { validAddress } from '../src/recipient.js'

export const mailSchema = [
  'CREATE TABLE IF NOT EXISTS mail_batches(batch TEXT PRIMARY KEY,created INTEGER,draft TEXT,targets TEXT,closed INTEGER)',
  'CREATE TABLE IF NOT EXISTS mail_jobs(batch TEXT,student TEXT,stamp TEXT,status TEXT,updated INTEGER,ticket TEXT,PRIMARY KEY(batch,student))',
  'CREATE INDEX IF NOT EXISTS mail_stamp ON mail_jobs(stamp)',
  'CREATE TABLE IF NOT EXISTS mail_draft(k INTEGER PRIMARY KEY,draft TEXT)',
]
function template(d) {
  check(
    typeof d?.subject === 'string' &&
      d.subject.trim() &&
      d.subject.length <= 160 &&
      typeof d.message === 'string' &&
      d.message.trim() &&
      d.message.length <= 4000,
    'Check the email subject and message.',
  )
  return JSON.stringify({ subject: d.subject, message: d.message })
}
// Called inside the tracker transaction. No Gmail tokens, QR payloads or addresses in job history.
export function qrMail(q, owner, b, now = Date.now()) {
  check(owner, 'Only the tracker owner can email QR codes.')
  const one = (...args) => q(...args)[0]
  const { op, batch, previous } = b
  if (op === 'load') {
    const batches = q('SELECT * FROM mail_batches ORDER BY closed ASC, created DESC LIMIT 20').map(
      (row) => {
        const jobs = new Map(
          q('SELECT student,status,updated FROM mail_jobs WHERE batch=?', row.batch).map((x) => [
            x.student,
            x,
          ]),
        )
        return {
          ...row,
          draft: JSON.parse(row.draft),
          targets: JSON.parse(row.targets).map(([student, stamp]) => ({
            student,
            stamp,
            status: row.closed ? 'Cancelled' : 'Pending',
            ...jobs.get(student),
          })),
        }
      },
    )
    return {
      batches,
      draft: JSON.parse(one('SELECT draft FROM mail_draft WHERE k=1')?.draft || 'null'),
      sent: q(
        "SELECT DISTINCT student FROM mail_jobs JOIN qr_contacts USING(student,stamp) WHERE status='Sent'",
      ).map((x) => x.student),
    }
  }
  if (op === 'save' || op === 'start') {
    const draft = template(b.draft)
    q('INSERT OR REPLACE INTO mail_draft VALUES(1,?)', draft)
    if (op === 'save') return {}
    check(
      !one('SELECT 1 FROM mail_batches WHERE closed=0'),
      'An existing batch needs attention. Reopen Email QR codes.',
    )
    const targets = b.targets
    check(
      Array.isArray(targets) &&
        targets.length &&
        targets.length <= 5000 &&
        targets.every(
          (pair) =>
            Array.isArray(pair) &&
            pair.length === 2 &&
            typeof pair[0] === 'string' &&
            pair[0].length <= 50 &&
            /^[A-F0-9]{32}$/.test(pair[1]),
        ) &&
        new Set(targets.map((x) => x[0])).size === targets.length,
      'Sync changes before sending and select unique members.',
    )
    const sent = new Set(
      q("SELECT DISTINCT stamp FROM mail_jobs WHERE status='Sent'").map((x) => x.stamp),
    )
    check(
      targets.every(([student, stamp]) => !sent.has(stamp) || b.repeats?.includes(student)),
      'Previous deliveries changed. Check the recipients again.',
    )
    const key = id()
    q('INSERT INTO mail_batches VALUES(?,?,?,?,0)', key, now, draft, JSON.stringify(targets))
    return { batch: key }
  }
  const record = one('SELECT * FROM mail_batches WHERE batch=?', batch)
  check(record, 'Batch unavailable.')
  if (previous) {
    check(['Sent', 'Failed', 'Uncertain'].includes(previous.status), 'Invalid result.')
    check(
      one(
        "UPDATE mail_jobs SET status=?,updated=?,ticket=NULL WHERE batch=? AND student=? AND ticket=? AND status='Uncertain' RETURNING student",
        previous.status,
        now,
        batch,
        previous.student,
        previous.ticket,
      ),
      'Delivery status changed. Reopen history.',
    )
  }
  if (op === 'finish') return {}
  check(!record.closed, 'Batch already closed.')
  if (op === 'cancel') {
    check(
      !one("SELECT 1 FROM mail_jobs WHERE batch=? AND status='Uncertain'", batch),
      'Verify outstanding deliveries first.',
    )
    q('UPDATE mail_batches SET closed=1 WHERE batch=?', batch)
    return {}
  }
  const { student } = b
  const job = one('SELECT * FROM mail_jobs WHERE batch=? AND student=?', batch, student)
  if (op === 'review') {
    check(
      job?.status === 'Uncertain' && now - job.updated >= 60000 && ['Sent', 'Failed'].includes(b.status),
      'Wait one minute and verify the result in Gmail Sent.',
    )
    q(
      'UPDATE mail_jobs SET status=?,updated=?,ticket=NULL WHERE batch=? AND student=?',
      b.status,
      now,
      batch,
      student,
    )
    return {}
  }
  const target = JSON.parse(record.targets).find((x) => x[0] === student)
  check(
    op === 'claim' && target && (!job || (job.status === 'Failed' && b.retry)),
    'Already attempted or not in this batch.',
  )
  const stamp = target[1]
  const x = one(
    'SELECT s.*,c.email,c.normalized,c.stamp,p.expires FROM students s JOIN qr_contacts c ON c.student=s.id LEFT JOIN profiles p ON p.student=s.id WHERE s.id=?',
    student,
  )
  const allowed =
    x?.active &&
    x.stamp === stamp &&
    x.qr === b.qr &&
    x.email === b.email &&
    x.name === b.name &&
    x.g === b.g &&
    validAddress(x.email) &&
    (!x.expires || x.expires > now) &&
    one('SELECT count(*) n FROM qr_contacts WHERE normalized=?', x.normalized).n === 1 &&
    !one(
      "SELECT 1 FROM mail_jobs WHERE stamp=? AND (status='Uncertain' OR (status='Sent' AND updated>=?))",
      stamp,
      record.created,
    )
  const ticket = allowed ? id() : null
  q(
    'INSERT OR REPLACE INTO mail_jobs VALUES(?,?,?,?,?,?)',
    batch,
    student,
    stamp,
    allowed ? 'Uncertain' : 'Skipped',
    now,
    ticket,
  )
  return { ticket }
}

export function removeMailIdentity(q, student) {
  q('DELETE FROM mail_jobs WHERE student=?', student)
  for (const row of q('SELECT batch,targets FROM mail_batches')) {
    const records = JSON.parse(row.targets)
    const rest = records.filter((pair) => pair[0] !== student)
    if (rest.length !== records.length)
      q('UPDATE mail_batches SET targets=? WHERE batch=?', JSON.stringify(rest), row.batch)
  }
}
