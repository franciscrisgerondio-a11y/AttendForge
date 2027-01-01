import React, { useState, useEffect } from 'react'
import { renderCode } from './qr-render.js'
import { CameraBox } from './scanner.jsx'
const locate = () =>
  new Promise((resolve, reject) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          ({ coords: c }) => resolve({ lat: c.latitude, lon: c.longitude }),
          () => reject(Error('Allow location access to continue.')),
          { enableHighAccuracy: true, timeout: 12000 },
        )
      : reject(Error('Location unavailable.')),
  )
export const guestLink = (guest, token) =>
  location.origin + location.pathname + '#guest=' + guest + '&token=' + token
export function Gate({ api, sid, tid, out }) {
  const [data, set] = useState(null),
    [error, fail] = useState('')
  const [radius, choose] = useState(0)
  const [rotate, toggle] = useState(false)
  useEffect(() => {
    if (!data) return
    if (!data.rotating) {
      const timer = setTimeout(() => {
        set(null)
        fail('Session QR expired. Display a new code.')
      }, 600000)
      return () => clearTimeout(timer)
    }
    const timer = setTimeout(() => issue(false, data.token), 60000)
    return () => clearTimeout(timer)
  }, [data])
  async function issue(stop = false, previous) {
    try {
      const fence = stop || !radius ? null : previous ? data.fence : { ...(await locate()), radius }
      const r = await api({ action: 'gate', fence, sid, out, stop, rotate, previous })
      set(stop ? null : { ...r, rotating: rotate })
      fail('')
    } catch (e) {
      if (previous) set(null)
      fail(e.message)
    }
  }
  return (
    <details>
      <summary>Participant self check-{out ? 'out' : 'in'}</summary>
      <p>
        Participants sign in with Google and use a personal pass or a linked student ID. Displaying a
        code replaces the previous one for this tracker.
      </p>
      <label>
        Location check
        <select value={radius} disabled={!!data} onChange={(e) => choose(+e.target.value)}>
          {[0, 50, 100, 250, 500].map((n) => (
            <option key={n} value={n}>
              {n ? n + ' m from this device' : 'Off'}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={rotate}
          disabled={!!data}
          onChange={(e) => toggle(e.target.checked)}
        />
        Rotate every minute while this page is open
      </label>
      <button onClick={() => issue()}>Display session QR</button>
      <button onClick={() => issue(true)}>Revoke code</button>
      {data && (
        <div>
          <img
            style={{ width: 'min(100%,380px)' }}
            alt="Session QR"
            src={renderCode(guestLink(tid, data.token) + (data.fence ? '&near=1' : ''))}
          />
          <p>Expires {new Date(data.until).toLocaleTimeString()}</p>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
export function Family({ members, send, tid, excuses }) {
  const link = guestLink(tid, 'portal')
  return (
    <details>
      <summary>Student & parent access</summary>
      <h3>Requests · {excuses?.length || 0}</h3>
      {excuses?.map((x) => (
        <article key={JSON.stringify(x)}>
          <p>
            {x.day} · {x.name} · {x.student} · {x.account}
          </p>
          <p>{x.reason}</p>
          {[true, false].map((approve) => (
            <button
              key={String(approve)}
              onClick={() => send('reviewExcuse', { approve, sid: x.sid, student: x.student })}
            >
              {approve ? 'Approve' : 'Deny'}
            </button>
          ))}
        </article>
      ))}
      <p>
        Link a verified Google email to one student ID. Review the address before granting access. Only
        linked, active participants appear.
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          send('family', Object.fromEntries(new FormData(e.target)))
        }}
      >
        <input required name="student" aria-label="Link student ID" placeholder="Student ID" />
        <input
          required
          name="account"
          type="email"
          aria-label="Linked Google email"
          placeholder="Google email"
        />
        <select name="relation" aria-label="Relationship">
          <option>Student</option>
          <option>Parent</option>
        </select>
        <button>Grant access</button>
      </form>
      <label>
        Share this portal link
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      {members?.map((x) => (
        <div key={JSON.stringify(x)}>
          {x.student} · {x.account} · {x.relation}
          <button onClick={() => send('family', { ...x, remove: true })}>Revoke</button>
        </div>
      ))}
    </details>
  )
}
function Portal({ request, logout }) {
  const [rows, R] = useState([]),
    [msg, M] = useState('Loading…')
  function load() {
    request({ portal: true })
      .then((r) => {
        R(r.rows)
        M(r.rows.length ? 'Latest 200 records' : 'No linked records available.')
      })
      .catch((e) => {
        R([])
        M(e.message)
      })
  }
  useEffect(load, [])
  return (
    <main className="hubPage stack">
      <h1>My attendance</h1>
      <p role="status">{msg}</p>
      <button onClick={load}>Refresh records</button>
      {rows.map((x) => (
        <article className="card" key={JSON.stringify([x.sid, x.student])}>
          <b>
            {x.name} · {x.relation}
          </b>
          <p>
            {x.day} · {x.session} · {x.status} · {x.arrival} {x.departure}
          </p>
          {x.excuse ||
            (x.status === 'Absent' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  request({
                    portal: true,
                    excuse: e.target.reason.value,
                    sid: x.sid,
                    student: x.student,
                  })
                    .then(load)
                    .catch((e) => M(e.message))
                }}
              >
                <input
                  aria-label="Reason for absence"
                  name="reason"
                  maxLength={300}
                  required
                  placeholder="Brief reason for absence"
                />
                <button>Request excuse</button>
              </form>
            ))}
        </article>
      ))}
      <button onClick={logout}>Sign out</button>
    </main>
  )
}
export function Admissions({ state, send, tid }) {
  const f = state.registration
  return (
    <details>
      <summary>Public registration · {state.applicants?.length || 0} waiting</summary>
      <p>
        Anyone with this link can apply after Google sign-in. Approval links the applicant’s account to
        the new student.
      </p>
      {f ? (
        <>
          <input
            readOnly
            aria-label="Registration link"
            value={guestLink(tid, f.token) + '&apply=1'}
            onFocus={(e) => e.target.select()}
          />
          <button onClick={() => send('registration', { stop: true, questions: [] })}>
            Close registration
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send('registration', {
              questions: e.target.questions.value
                .split('\n')
                .map((x) => x.trim())
                .filter(Boolean),
            })
          }}
        >
          <label>
            Up to six optional questions, one per line
            <textarea name="questions" />
          </label>
          <button>Open registration</button>
        </form>
      )}
      {state.applicants?.map((x) => (
        <form
          className="card stack"
          key={x.account}
          onSubmit={(e) => {
            e.preventDefault()
            send('registration', {
              account: x.account,
              approve: true,
              ...Object.fromEntries(new FormData(e.target)),
            })
          }}
        >
          <b>
            {x.name} · {x.account}
          </b>
          {JSON.parse(x.answers).map(([q, v], i) => (
            <p key={i}>
              {q} · {v}
            </p>
          ))}
          <input
            placeholder="Assign student ID"
            required
            name="student"
            aria-label="Assign student ID"
          />
          <select
            name="g"
            aria-label="Enrollment group"
            hidden={
              !state.groups?.length || (state.groups.length === 1 && state.groups[0] === 'Everyone')
            }
          >
            {(state.groups || []).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button>Approve and enroll</button>
          <button type="button" onClick={() => send('registration', { account: x.account })}>
            Decline
          </button>
        </form>
      ))}
    </details>
  )
}
function Apply({ query, request, logout }) {
  const [form, F] = useState(null),
    [msg, M] = useState(''),
    body = { registration: true, token: query.get('token') }
  useEffect(() => {
    request(body)
      .then(F)
      .catch((e) => M(e.message))
  }, [])
  return (
    <main className="hubPage stack">
      <h1>{form?.title} registration</h1>
      <p role="status">{msg}</p>
      {form && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const d = new FormData(e.target)
            request({ ...body, submit: true, name: d.get('name'), answers: d.getAll('answer') })
              .then((r) => {
                M(r.message)
                F(null)
              })
              .catch((e) => M(e.message))
          }}
        >
          <label>
            Name
            <input name="name" required maxLength={100} />
          </label>
          {form.questions.map((x, i) => (
            <label key={i}>
              {x}
              <input name="answer" maxLength={120} />
            </label>
          ))}
          <button>Submit for approval</button>
        </form>
      )}
      <button onClick={logout}>Sign out</button>
    </main>
  )
}
export function Participant(props) {
  if (props.query.has('apply')) return <Apply {...props} />
  if (props.query.get('token') === 'portal') return <Portal {...props} />
  return <Arrival {...props} />
}
function Arrival({ request, query, logout }) {
  const [msg, set] = useState(''),
    [busy, wait] = useState(false),
    [done, finish] = useState(false)
  async function submit(value, linked) {
    if (busy) return
    wait(true)
    try {
      const r = await request({
        value,
        linked,
        position: query.has('near') ? await locate() : null,
        token: query.get('token'),
      })
      finish(true)
      set(r.message)
    } catch (e) {
      set(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <main className="card stack" style={{ maxWidth: 560, margin: '2rem auto' }}>
      <h1>Attendance</h1>
      <p role="status">{msg}</p>
      {!done && (
        <>
          {query.has('near') && (
            <p>
              This session checks your location when you submit. Your coordinates are not saved with
              attendance.
            </p>
          )}
          <details>
            <summary>Using the same phone? Check in with your linked account</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                submit(undefined, e.target.elements.namedItem('student').value)
              }}
            >
              <label>
                Your student ID
                <input name="student" required maxLength="50" />
              </label>
              <button disabled={busy}>Use linked student ID</button>
            </form>
            <small>Available when the organizer linked your Google account as a student.</small>
          </details>
          <p>Scan your personal QR or enter its pass code.</p>
          <CameraBox manual={false} paused={busy} onCode={(value) => submit(value)} notify={set} />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit(e.target.pass.value)
            }}
          >
            <input required name="pass" aria-label="Personal pass" />
            <button disabled={busy}>Record attendance</button>
          </form>
        </>
      )}
      <button onClick={logout}>Sign out</button>
    </main>
  )
}
