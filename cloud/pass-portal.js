import { check, id } from '../src/model.js'
import { validAddress, mailbox } from '../src/recipient.js'
import { snapshot } from '../src/themes.js'
import { getValue, putValue } from './operations.js'
export const passSchema = [
  'CREATE TABLE IF NOT EXISTS pass_access(student TEXT PRIMARY KEY,stamp TEXT,claimed INTEGER,blocked INTEGER DEFAULT 0)',
  'CREATE TRIGGER IF NOT EXISTS pass_removed AFTER DELETE ON students BEGIN DELETE FROM pass_access WHERE student=OLD.id; END',
]
const denied =
  'Pass unavailable. Check your Google account or ask the organizer to check your address and link.'
export function passPortal(q, p, user, owner, b, now = Date.now(), record, claims) {
  const config = getValue(q, 'passPortal', {
    key: '',
    message: 'Welcome, {{FirstName}}! Present your QR code at check-in.',
  })
  if (b.action === 'claimPass') {
    check(config.key && b.key === config.key && validAddress(user.email), denied)
    // Use aliases only to detect collisions. Never deliver to a different address.
    const matches = q(
      'SELECT student,email,stamp FROM qr_contacts WHERE normalized=? LIMIT 2',
      mailbox(user.email),
    )
    const c = matches[0]
    check(matches.length === 1 && c.email.toLowerCase() === user.email.toLowerCase(), denied)
    const member = q(
      'SELECT id,name,g,qr,expires FROM students LEFT JOIN profiles ON student=id WHERE id=? AND active=1',
      c.student,
    )[0]
    const access = q('SELECT * FROM pass_access WHERE student=?', c.student)[0]
    check(member?.qr && !access?.blocked && (!member.expires || member.expires > now), denied)
    if (!access?.claimed || access.stamp !== c.stamp) {
      if (record) record(c.stamp, now)
      else q('INSERT OR REPLACE INTO pass_access VALUES(?,?,?,0)', c.student, c.stamp, now)
    }
    return {
      member,
      message: config.message,
      theme: { ...snapshot(p), title: p.title, school: p.school },
    }
  }
  check(owner && b.action === 'managePass', 'Owner access required.')
  if (b.op === 'access') {
    check(
      typeof b.blocked === 'boolean' && q('SELECT 1 FROM students WHERE id=?', b.student).length,
      'Member unavailable.',
    )
    q(
      'INSERT INTO pass_access(student,blocked) VALUES(?,?) ON CONFLICT(student) DO UPDATE SET blocked=excluded.blocked WHERE blocked<>excluded.blocked',
      b.student,
      +b.blocked,
    )
  } else if (b.op === 'save') {
    check(
      typeof b.message === 'string' && b.message.length <= 1000 && typeof b.enabled === 'boolean',
      'Check the welcome message.',
    )
    check(b.current === config.key, 'Portal changed. Reopen the sharing panel.')
    const key = b.enabled ? config.key || id() : ''
    const message = b.message.trim()
    if (key !== config.key || message !== config.message) {
      config.key = key
      config.message = message
      putValue(q, 'passPortal', config)
    }
  } else check(['accessList', 'load'].includes(b.op), 'Unknown option.')
  return {
    ...config,
    claims: claims
      ? q(
          'SELECT c.student,c.stamp,a.student AS present,coalesce(a.blocked,0) blocked,CASE WHEN a.stamp=c.stamp THEN a.claimed END AS claimed FROM qr_contacts c LEFT JOIN pass_access a ON a.student=c.student UNION ALL SELECT student,NULL,student,blocked,NULL FROM pass_access WHERE NOT EXISTS (SELECT 1 FROM qr_contacts WHERE student=pass_access.student)',
        )
          .filter((x) => x.present || claims.has(x.stamp))
          .map(({ student, stamp, blocked, claimed }) => ({
            student,
            blocked,
            claimed: claimed || claims.get(stamp) || null,
          }))
      : q(
          'SELECT a.student,a.blocked,CASE WHEN a.stamp=c.stamp THEN a.claimed END AS claimed FROM pass_access a LEFT JOIN qr_contacts c ON a.student=c.student',
        ),
  }
}
