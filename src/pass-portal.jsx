import React, { useEffect, useRef, useState } from 'react'
import { Share2, Download, Printer, Copy } from 'lucide-react'
import { Badge } from './design.jsx'
import { Modal, save } from './ui.jsx'
import { issueCode, renderCode } from './qr-render.js'
import { classify } from './recipient.js'
import { PortalFrame, usePortalVisual } from './portal-visual.jsx'
import { brandStyle, screenProject } from './tracker.jsx'
import { fields, sample } from './qr-letter.js'

const expand = (text, p, m) => {
  const values = fields(p, m)
  return text.replace(/{{(\w+)}}/g, (tag, k) => (Object.hasOwn(values, k) ? values[k] : tag))
}

async function png(p, code, member) {
  const colors = (p.appearance?.screens?.Students || p.appearance?.base)?.vars || {}
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 1560
  const ctx = canvas.getContext('2d')
  const picture = async (src, y, w) => {
    const img = new Image()
    img.src = src
    await img.decode()
    ctx.drawImage(img, (1200 - w) / 2, y, w, w)
  }
  function label(text, y, size, bold = false) {
    ctx.fillStyle = colors['--ink'] || '#14243b'
    ctx.font =
      (bold ? 'bold ' : '') +
      size +
      'px ' +
      (colors[bold ? '--af-font' : '--af-body'] || brandStyle(p).fontFamily)
    ctx.textAlign = 'center'
    ctx.fillText(text, 600, y, 1080)
  }
  ctx.fillStyle = colors['--paper'] || '#fff'
  ctx.fillRect(0, 0, 1200, 1560)
  ctx.fillStyle = colors['--af-alt'] || p.brand
  ctx.fillRect(0, 0, 1200, 30)
  if (p.logo) await picture(p.logo, 75, 120).catch(() => {})
  label(p.school || p.title, 270, 56, true)
  label(member ? p.title : 'Scan to get your personal QR', 360, 48)
  ctx.fillStyle = '#fff'
  ctx.fillRect(148, 390, 904, 904)
  await picture(code, 402, 880)
  label(member ? member.name : 'Sign in with Google', 1360, 64, true)
  label(
    member
      ? [p.card.number && member.id, p.card.group && member.g !== 'Everyone' && member.g]
          .filter(Boolean)
          .join(' · ')
      : 'Use the account registered with your organizer.',
    1450,
    40,
  )
  const data = await new Promise((resolve) => canvas.toBlob(resolve))
  if (!data) throw Error('Could not create the PNG.')
  await save(member ? 'My-QR.png' : 'QR-portal-poster.png', data, 'image/png')
}

export function SharePass(props) {
  const [open, set] = useState(false)
  return (
    <>
      <button className="portalLaunch" onClick={() => set(true)}>
        <Share2 />
        Share QR portal
      </button>
      {open &&
        (props.available ? (
          <Panel {...props} close={() => set(false)} />
        ) : (
          <Modal title="Share QR portal" close={() => set(false)}>
            <p>
              {props.preview
                ? 'This is a preview. Publish the tracker, then open Members as its owner to enable the portal.'
                : !props.p.hosted
                  ? 'The sign-in portal needs a hosted shared tracker. Open your published tracker as its owner.'
                  : 'Ask the tracker owner to enable the portal and share the link.'}
            </p>
            <p>To share one pass, open the member’s QR and choose Share QR.</p>
          </Modal>
        ))}
    </>
  )
}
function Panel({ students, p, api, close }) {
  const [data, D] = useState(null),
    [message, M] = useState(''),
    [busy, B] = useState(false),
    [note, N] = useState(''),
    [search, S] = useState('')
  const input = useRef()
  async function run(op, extra = {}, success = '') {
    B(true)
    N('')
    try {
      const r = await api({ action: 'managePass', op, ...extra })
      D(r)
      if (op !== 'access' && op !== 'accessList') M(r.message)
      N(success)
    } catch (e) {
      N(e.message)
    } finally {
      B(false)
    }
  }
  useEffect(() => {
    run('load')
  }, [])
  const link = data?.key ? location.origin + '/#guest=' + p.id + '&pass=' + data.key : ''
  const code = React.useMemo(() => link && renderCode(link, null, 880), [link])
  const claims = new Map(data?.claims.map((x) => [x.student, x]))
  const rows = classify(students).map((x) => ({ ...x, ...claims.get(x.id) }))
  const ready = rows.filter((x) => x.reason === 'Ready' && !x.blocked)
  const submit = (enabled) =>
    run(
      'save',
      { message, enabled, current: data.key },
      enabled ? 'Portal saved.' : 'Access disabled. Re-enabling creates a new link.',
    )
  return (
    <Modal title="Share QR portal" close={close} wide variant="passPanel">
      <div className="portalStack">
        {note && <div role="status">{note}</div>}
        {!data ? (
          busy ? (
            'Loading…'
          ) : (
            <button onClick={() => run('load')}>Retry</button>
          )
        ) : (
          <>
            <div className="portalColumns">
              <div className="portalStack">
                <strong>{link ? 'Portal enabled' : 'Portal disabled'}</strong>
                <p>
                  Members sign in with the Google address in their QR email field. Check addresses before
                  sharing.
                </p>
                {link && (
                  <>
                    <label>
                      Portal link
                      <input readOnly value={link} onFocus={(e) => e.target.select()} />
                    </label>
                    <div className="row wrap">
                      {typeof navigator.share === 'function' && (
                        <button
                          onClick={async () => {
                            try {
                              await navigator.share({ title: p.title, url: link })
                            } catch (e) {
                              if (e.name !== 'AbortError') N('Choose Copy link to share manually.')
                            }
                          }}
                        >
                          <Share2 />
                          Share link
                        </button>
                      )}
                      <button
                        className="primary"
                        onClick={() =>
                          navigator.clipboard.writeText(link).then(
                            () => N('Link copied.'),
                            () => N('Select the link above to copy it.'),
                          )
                        }
                      >
                        <Copy />
                        Copy link
                      </button>
                      <button onClick={() => png(p, code).catch((e) => N(e.message))}>
                        <Download />
                        Download poster
                      </button>
                    </div>
                    <img
                      alt="Scan to open the QR portal"
                      style={{ width: 166, justifySelf: 'center' }}
                      src={code}
                    />
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            'Disable this link for everyone? Downloaded passes stay valid until replaced.',
                          )
                        )
                          submit(false)
                      }}
                    >
                      Disable portal
                    </button>
                  </>
                )}
              </div>
              <div className="portalStack">
                <label>
                  Welcome message
                  <textarea
                    rows={4}
                    ref={input}
                    maxLength={1000}
                    value={message}
                    onChange={(e) => M(e.target.value)}
                  />
                </label>
                <div className="row wrap">
                  {Object.keys(fields(p, sample)).map((k) => (
                    <button
                      key={k}
                      onClick={() => {
                        const el = input.current
                        if (el.value.length + k.length + 4 > 1000) return
                        el.setRangeText('{{' + k + '}}', el.selectionStart, el.selectionEnd, 'end')
                        M(el.value)
                        el.focus()
                      }}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <small>Preview · {expand(message, p, ready[0] || sample)}</small>
                <button
                  disabled={busy || (link && message === data.message)}
                  className="primary"
                  onClick={() => submit(true)}
                >
                  {link ? 'Save message' : 'Enable portal'}
                </button>
              </div>
            </div>
            <div className="row wrap between">
              <strong>
                {ready.filter((x) => x.claimed).length} of {ready.length} eligible members claimed
              </strong>
              <button disabled={busy} onClick={() => run('accessList')}>
                Refresh status
              </button>
            </div>
            <small>
              Claimed means the current pass was retrieved. Resolve missing, invalid or shared addresses
              under Members → Edit. Blocking stops retrieval. Replace the QR to invalidate saved copies.
            </small>
            <input
              type="search"
              aria-label="Find a member"
              placeholder="Find a member"
              value={search}
              onChange={(e) => S(e.target.value)}
            />
            <div className="portalRoster">
              {rows
                .filter((x) =>
                  [x.id, x.name, x.contactEmail].join(' ').toLowerCase().includes(search.toLowerCase()),
                )
                .map((x) => (
                  <div key={x.id} className="row between wrap">
                    <div>
                      <strong>{x.name}</strong> · {x.id}
                      <br />
                      {x.contactEmail} ·{' '}
                      {x.blocked
                        ? 'Blocked'
                        : x.reason !== 'Ready'
                          ? x.reason
                          : x.claimed
                            ? 'Claimed ' + new Date(x.claimed).toLocaleString()
                            : 'Unclaimed'}
                    </div>
                    <button
                      disabled={busy}
                      onClick={() => run('access', { student: x.id, blocked: !x.blocked })}
                    >
                      {x.blocked ? 'Allow' : 'Block'}
                    </button>
                  </div>
                ))}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

export function PersonalPass({ portalBrand, email, logout, fetchPass, compile, brandStyle, initial }) {
  const [data, D] = useState(null),
    [error, E] = useState(''),
    [retry, R] = useState(0)
  useEffect(() => {
    let alive = true,
      timer
    D(null)
    E('')
    async function load() {
      try {
        const { member, theme, message } = await fetchPass()
        const p = { ...initial(), ...theme }
        p.appearance = compile(p)
        const url = await issueCode(member.qr, p.card, 640, p.logo).catch(() => renderCode(member.qr))
        if (!alive) return
        if (member.expires > 0 && member.expires <= Date.now()) throw Error('This pass has expired.')
        D({ member: { ...member, url }, p, message })
        if (member.expires > 0 && member.expires - Date.now() < 2147483647)
          timer = setTimeout(() => {
            D(null)
            E('This pass has expired.')
          }, member.expires - Date.now())
      } catch (e) {
        if (alive) E(e.message)
      }
    }
    load()
    function hide() {
      if (document.hidden) {
        alive = false
        D(null)
        clearTimeout(timer)
      } else R((n) => n + 1)
    }
    function restore(e) {
      if (e.persisted) R((n) => n + 1)
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pageshow', restore)
    return () => {
      alive = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pageshow', restore)
    }
  }, [retry])
  const refresh = () => R((n) => n + 1)
  const Gate = portalBrand ? PortalFrame : 'main'
  if (!data)
    return (
      <Gate {...(portalBrand ? { project: portalBrand } : {})} className="hubPage stack">
        <h1>Personal QR</h1>
        <p>{email}</p>
        <p role="status">{error || 'Checking your pass…'}</p>
        {error && <button onClick={refresh}>Try again</button>}
        <button onClick={logout}>Sign out</button>
      </Gate>
    )
  return <PassView {...data} {...{ brandStyle, logout, refresh, email }} />
}
export function PassView({ member, p, message, brandStyle, logout, refresh, email }) {
  p = screenProject(p, 'Students')
  const visual = usePortalVisual(p, 'Students')
  const [error, E] = useState('')
  return (
    <main
      className={'track personalPortal ' + p.mode + ' ' + p.buttons + (p.motion ? '' : ' still')}
      {...visual}
    >
      <section className="portalStack">
        {p.banner && <img className="passCover" alt="" src={p.banner} />}
        <h1>{p.title}</h1>
        {message && <p style={{ whiteSpace: 'pre-wrap' }}>{expand(message, p, member)}</p>}
        <Badge p={{ ...p, school: p.school || p.title }} record={member} />
        <small>Keep this pass private. Save a copy for offline check-in.</small>
        <div className="row wrap">
          <button
            className="primary"
            onClick={() => png(p, member.url, member).catch((e) => E(e.message))}
          >
            <Download />
            Download PNG
          </button>
          <button onClick={() => window.print()}>
            <Printer />
            Print card
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <small>{email}</small>
        <div className="row wrap">
          <button onClick={refresh}>Refresh pass</button>
          <button onClick={logout}>Sign out</button>
        </div>
      </section>
    </main>
  )
}
