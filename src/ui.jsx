import { askUser } from './ask.js'
import React, { useState, useEffect, useRef } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  Shield,
  ScanLine,
  User,
  GraduationCap,
  BookOpen,
  ChevronDown,
  Download,
  UserRoundCheck,
} from 'lucide-react'
import { rights, deps, keys, role, sections, colors, available, validRoles, id } from './model.js'
export async function save(name, data, type = 'application/json') {
  const file = new Blob([data], { type })
  if (window.AttendForgeFiles) {
    if (file.size > 50000000) throw Error('Choose a file under 50 MB.')
    const url = await new Promise((ok, fail) => {
      const reader = new FileReader()
      reader.onload = () => ok(reader.result)
      reader.onerror = () => fail(reader.error)
      reader.readAsDataURL(file)
    })
    window.AttendForgeFiles.save(name, type, url.split(',')[1])
    return
  }
  if (window.__TAURI_INTERNALS__) {
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke('save_file', { name, bytes: Array.from(new Uint8Array(await file.arrayBuffer())) })
  }
  const el = document.createElement('a')
  el.href = URL.createObjectURL(file)
  el.download = name
  el.click()
  setTimeout(() => URL.revokeObjectURL(el.href), 30000)
}
export function Field({ label, value, onChange, options, help, ...rest }) {
  const attrs = {
    value: value ?? '',
    onChange: (e) => onChange(rest.type === 'number' ? Number(e.target.value) : e.target.value),
    ...rest,
  }
  return (
    <label className="field">
      <span>{label}</span>
      {options ? (
        <select {...attrs}>
          {options.map((x) => (
            <option key={x.value ?? x} value={x.value ?? x}>
              {x.label ?? x}
            </option>
          ))}
        </select>
      ) : rest.rows ? (
        <textarea {...attrs} />
      ) : (
        <input {...attrs} />
      )}
      {help && <small>{help}</small>}
    </label>
  )
}
export function Toggle({ value, onChange, children, disabled }) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={!!value}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
      />
      <span>{children}</span>
    </label>
  )
}
// The setup steps and tracker share an overflow-aware navigation strip.
// Offset measurements stay in layout pixels even inside a scaled preview.
export function Navigation({ label, selected, children, layout }) {
  const bar = useRef(null)
  const [edges, setEdges] = useState(0)
  const scroll = (list, delta) => {
    const next = [...list.children].find((b) =>
      delta > 0
        ? b.offsetLeft >= list.scrollLeft + list.clientWidth - 1
        : b.offsetLeft >= list.scrollLeft - list.clientWidth - 8,
    )
    if (next) list.scrollLeft = next.offsetLeft
  }
  React.useLayoutEffect(() => {
    const el = bar.current
    const strip = el.parentElement
    const update = () =>
      setEdges(
        strip.hasAttribute('data-pages')
          ? (el.scrollLeft > 1 ? 1 : 0) | (el.scrollLeft + el.clientWidth < el.scrollWidth - 1 ? 2 : 0)
          : 0,
      )
    const reveal = () => {
      const current = el.querySelector('[aria-current]')
      if (current && strip.hasAttribute('data-pages')) {
        if (current.offsetLeft < el.scrollLeft) el.scrollLeft = current.offsetLeft
        else if (current.offsetLeft + current.offsetWidth > el.scrollLeft + el.clientWidth)
          el.scrollLeft = current.offsetLeft + current.offsetWidth - el.clientWidth
      }
      update()
    }
    // Reserve two arrow buttons only when the row cannot fit its labels.
    const resize = () => {
      const width = strip.clientWidth
      const compact = width < 630
      const unit = label === 'Setup steps' ? (compact ? 110 : 160) : compact ? 78 : 128
      const pages =
        getComputedStyle(el).flexDirection === 'row' && width > 0 && el.childElementCount * unit > width
      strip.toggleAttribute('data-pages', pages)
      strip.toggleAttribute('data-stacked', compact && getComputedStyle(el).flexDirection === 'row')
      const slots = Math.max(1, Math.floor((width - 72) / unit))
      strip.style.setProperty('--slot', pages ? 'calc((100% + 4px) / ' + slots + ' - 4px)' : 'auto')
      reveal()
    }
    let frame = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(resize)
    })
    ro.observe(strip)
    ro.observe(el)
    el.addEventListener('scroll', update, { passive: true })
    resize()
    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      el.removeEventListener('scroll', update)
    }
  }, [selected, React.Children.count(children), label, layout])
  return (
    <div className="navStrip">
      <button
        className="stripArrow"
        aria-label={'Scroll ' + label + ' left'}
        disabled={!(edges & 1)}
        onClick={() => scroll(bar.current, -1)}
      >
        <ChevronLeft />
      </button>
      <nav ref={bar} aria-label={label}>
        {children}
      </nav>
      <button
        className="stripArrow"
        aria-label={'Scroll ' + label + ' right'}
        disabled={!(edges & 2)}
        onClick={() => scroll(bar.current, 1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
}

export function Modal({ title, children, close, wide = false, variant = '' }) {
  const titleId = React.useId()
  const ref = useRef()
  React.useLayoutEffect(() => {
    const d = ref.current,
      opener = document.activeElement
    d.showModal()
    d.querySelector('[data-initial-focus]')?.focus()
    return () => {
      d.close()
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      aria-labelledby={titleId}
      ref={ref}
      className={[wide ? 'wide' : '', variant].filter(Boolean).join(' ')}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="row between modalhead">
        <h2 id={titleId}>{title}</h2>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Mark() {
  return (
    <svg viewBox="0 0 36 36" width="34" height="34" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#006856" />
      <path d="M5 27 15 7H21L28 21 24 25 18 13 11 27Z" fill="#fff" />
      <path d="M14 23L17 20 20 23 29 13 32 16 20 29Z" fill="#ffcf6e" />
    </svg>
  )
}
export const icons = { User, Shield, ScanLine, GraduationCap, BookOpen, UserRoundCheck }
export function Roles({ p, set, preview, live = false }) {
  const [matrix, show] = useState(false)
  const [sel, select] = useState(p.roles[0]?.id),
    [err, error] = useState('')
  const r = p.roles.find((r) => r.id === sel) || p.roles[0],
    I = icons[r?.icon] || User
  function update(o) {
    const next = { ...r, ...o }
    if (!available(next).includes(next.home)) next.home = available(next)[0] || 'Overview'
    set({ roles: p.roles.map((x) => (x === r ? next : x)) })
  }
  function add(base = role()) {
    const next = { ...base, id: id() }
    set({ roles: [...p.roles, next] })
    select(next.id)
  }
  function toggle(k, on) {
    const out = new Set(r.perm)
    if (on) {
      out.add(k)
      for (const d of deps[k] || []) out.add(d)
    } else {
      out.delete(k)
      for (const [dep, list] of Object.entries(deps)) if (list.includes(k)) out.delete(dep)
    }
    update({ perm: [...out] })
  }
  return (
    <div className="stack">
      <button onClick={() => show(true)}>Compare permissions</button>
      {matrix && (
        <Modal title="Permission matrix" wide close={() => show(false)}>
          <p>Edit the selected role below. All changes stay in the draft until you generate or save.</p>
          <div
            className="scroll comparison"
            tabIndex={0}
            role="region"
            aria-label="Permission comparison"
          >
            <table>
              <thead>
                <tr>
                  <th>Permission</th>
                  <th>{p.ownerLabel}</th>
                  {p.roles.map((x) => (
                    <th key={x.id}>
                      <button
                        aria-pressed={x === r}
                        onClick={() => select(x.id)}
                        className={x === r ? 'chosen' : ''}
                      >
                        {x.name}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(Object.assign({}, ...Object.values(rights))).map(([k, l]) => (
                  <tr key={k}>
                    <td>{l}</td>
                    <td>Yes</td>
                    {p.roles.map((x) => (
                      <td key={x.id}>
                        {x === r ? (
                          <input
                            type="checkbox"
                            aria-label={l + ' for ' + x.name}
                            checked={r.perm.includes(k)}
                            disabled={k in rights.Administration && r.scope !== 'All'}
                            onChange={(e) => toggle(k, e.target.checked)}
                          />
                        ) : x.perm.includes(k) ? (
                          'Yes'
                        ) : (
                          '—'
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
      {!live && (
        <Field
          label="Owner display title"
          value={p.ownerLabel}
          onChange={(v) => set({ ownerLabel: v })}
          help="Only the owner can change roles or transfer ownership."
        />
      )}
      <div className="row wrap">
        {p.roles.map((x) => (
          <button
            key={x.id}
            aria-pressed={x === r}
            className={x === r ? 'chosen' : ''}
            onClick={() => select(x.id)}
          >
            <i style={{ background: x.color, outline: '1px solid currentColor' }} />
            {x.name || 'Untitled'}
            {!x.enabled ? ' · Off' : ''}
          </button>
        ))}
        <button onClick={() => add()}>+ Add role</button>
      </div>
      {r && (
        <>
          <div className="row between">
            <h3>
              <I color={`color-mix(in srgb, ${r.color} 35%, currentColor)`} /> {r.name}
            </h3>
            <Toggle value={r.enabled} onChange={(enabled) => update({ enabled })}>
              Enabled
            </Toggle>
          </div>
          <Field label="Role name" value={r.name} onChange={(name) => update({ name })} maxLength={48} />
          <Field
            label="Description"
            value={r.description}
            maxLength={200}
            onChange={(description) => update({ description })}
          />
          <Field
            label="Invited by"
            value={r.parent || ''}
            options={[
              { value: '', label: 'Any authorized manager' },
              ...p.roles
                .filter((x) => x.id !== r.id && x.perm.includes('invite'))
                .map((x) => ({ value: x.id, label: x.name })),
            ]}
            onChange={(parent) => update({ parent })}
            help="The owner can always invite. A named manager and its parent roles must hold all permissions granted here."
          />
          {p.roles.length > 1 && (
            <Field
              label="Copy permissions from"
              value=""
              options={[
                { value: '', label: 'Choose another role' },
                ...p.roles.filter((x) => x !== r).map((x) => ({ value: x.id, label: x.name })),
              ]}
              onChange={(rid) => {
                const src = p.roles.find((x) => x.id === rid)
                if (src) update({ perm: [...src.perm], scope: src.scope })
              }}
            />
          )}
          <div className="pair">
            <Field
              label="Access scope"
              options={[
                { label: 'Assigned groups', value: 'Assigned' },
                { label: 'Entire institution', value: 'All' },
              ]}
              value={r.scope}
              onChange={(scope) =>
                update({
                  scope,
                  perm: r.perm.filter((k) => scope === 'All' || !(k in rights.Administration)),
                })
              }
            />
            <Field
              label="Start page"
              value={r.home}
              options={available(r)}
              onChange={(home) => update({ home })}
            />
          </div>
          <div className="row wrap">
            {colors.map((c) => (
              <button
                aria-label={'Role color ' + c}
                key={c}
                aria-pressed={c === r.color}
                className="swatch"
                style={{ background: c }}
                onClick={() => update({ color: c })}
              >
                {c === r.color && <Check />}
              </button>
            ))}
          </div>
          <div className="row wrap">
            {Object.entries(icons).map(([k, C]) => (
              <button
                aria-label={'Role icon ' + k}
                aria-pressed={k === r.icon}
                key={k}
                className={k === r.icon ? 'chosen' : ''}
                onClick={() => update({ icon: k })}
              >
                <C />
              </button>
            ))}
          </div>
          <div className="row wrap">
            <button
              onClick={() =>
                update({ perm: keys.filter((k) => r.scope === 'All' || !(k in rights.Administration)) })
              }
            >
              Select all
            </button>
            <button onClick={() => update({ perm: [] })}>Clear</button>
            <button onClick={() => add({ ...r, name: r.name + ' copy' })}>Duplicate</button>
            <button
              className="danger"
              onClick={async () => {
                if (await askUser.confirm('Delete ' + r.name + '?'))
                  set({ roles: p.roles.filter((x) => x !== r) })
              }}
            >
              Delete
            </button>
          </div>
          {Object.entries(rights).map(([name, list]) => (
            <fieldset key={name}>
              <legend>{name === 'Students' ? 'Members' : name}</legend>
              {name === 'Administration' && r.scope !== 'All' ? (
                <small>Requires institution-wide access.</small>
              ) : (
                Object.entries(list).map(([k, l]) => (
                  <Toggle key={k} value={r.perm.includes(k)} onChange={(on) => toggle(k, on)}>
                    {l}
                  </Toggle>
                ))
              )}
            </fieldset>
          ))}
          {r.perm.includes('analytics') && (
            <fieldset>
              <legend>Overview widgets</legend>
              {[
                ['trend', 'Attendance trend'],
                ['groups', 'Group performance'],
                ['students', 'Members below target'],
              ].map(([k, l]) => (
                <Toggle
                  key={k}
                  value={r.widgets.includes(k)}
                  onChange={(on) =>
                    update({ widgets: on ? [...r.widgets, k] : r.widgets.filter((x) => x !== k) })
                  }
                >
                  {l}
                </Toggle>
              ))}
            </fieldset>
          )}
          {preview && (
            <button className="primary" disabled={!r.enabled} onClick={() => preview(r.id)}>
              Preview as {r.name}
            </button>
          )}
        </>
      )}
      <div className="row wrap">
        <button onClick={() => save('Roles.json', JSON.stringify(p.roles))}>
          <Download /> Save roles
        </button>
        <label className="btn">
          Import roles
          <input
            hidden
            type="file"
            accept=".json"
            onChange={async (e) => {
              try {
                let roles = JSON.parse(await e.target.files[0].text())
                validRoles(roles, p.ownerLabel)
                set({ roles })
                error('')
              } catch (e) {
                error(e.message)
              }
            }}
          />
        </label>
      </div>
      {err && <p role="alert">{err}</p>}
    </div>
  )
}
