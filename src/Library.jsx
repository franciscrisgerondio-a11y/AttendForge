import React, { useEffect, useState } from 'react'
import { get, update, del } from 'idb-keyval'
import { snapshot } from './themes.js'
import { importDesign } from './theme-engine.js'
import { save } from './ui.jsx'
import { id } from './model.js'
import { askUser } from './ask.js'

const key = (uid) => 'af/design-history/' + uid
export function useRevisions(uid, p, dirty, notify) {
  useEffect(() => {
    if (!dirty || !uid) return
    const timeout = setTimeout(() => {
      const theme = snapshot(p)
      update(key(uid), (rows) => [{ theme, at: Date.now() }, ...(rows || [])].slice(0, 6)).catch(() =>
        notify('Local recovery unavailable. Export your design.'),
      )
    }, 1200)
    return () => clearTimeout(timeout)
  }, [uid, p, dirty])
}
export function Library({ p, record, change, prefs, ready, Mini, warn }) {
  const [q, search] = useState(''),
    [name, label] = useState(''),
    [versions, show] = useState([])
  const rows = prefs.saved || []
  const write = (saved) => change({ saved })
  const restore = (theme) => {
    try {
      record({ ...p, ...importDesign(theme, p) })
    } catch (err) {
      warn(err.message)
    }
  }
  async function refresh() {
    try {
      show((await get(key(p.id))) || [])
    } catch {
      warn('Local recovery unavailable.')
    }
  }
  useEffect(() => {
    refresh()
  }, [p.id])
  function add(theme, title) {
    if (rows.length >= 60) return warn('Library full. Export and remove a design before adding another.')
    write([{ key: id(), theme, label: title.slice(0, 56), at: Date.now() }, ...rows])
  }
  return (
    <div className="stack personalLibrary">
      <h3>My designs</h3>
      <small>
        Private to this browser profile. Files include your artwork. Export a copy before clearing site
        data.
      </small>
      <label className="field">
        Design name
        <input
          value={name}
          maxLength={56}
          placeholder={p.title}
          onChange={(e) => label(e.target.value)}
        />
      </label>
      <button
        className="primary"
        disabled={!ready}
        onClick={() => {
          add(snapshot(p), name.trim() || p.title)
          label('')
        }}
      >
        Save a copy
      </button>
      <div className="row wrap">
        <button onClick={() => save('Design.json', JSON.stringify(snapshot(p)))}>Export current</button>
        <label className="btn">
          Import design
          <input
            type="file"
            className="afFileInput"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files[0]
              e.target.value = ''
              if (!file) return
              try {
                if (file.size > 7200000) throw Error('Choose a file under 7.2 MB.')
                add(importDesign(JSON.parse(await file.text()), p), file.name.replace(/\.json$/i, ''))
              } catch (err) {
                warn(err.message)
              }
            }}
          />
        </label>
      </div>
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) refresh()
        }}
      >
        <summary>Recovery history</summary>
        <p>
          The last six edits that paused for 1.2 seconds on this device. Restoring updates the preview
          only.
        </p>
        <div className="stack">
          {versions.map((v) => (
            <button key={v.at} onClick={() => restore(v.theme)}>
              Restore {new Date(v.at).toLocaleString()}
            </button>
          ))}
          {!versions.length ? (
            <small>No local revisions yet.</small>
          ) : (
            <button
              onClick={async () => {
                if (await askUser.confirm('Clear this tracker’s recovery history?')) {
                  await del(key(p.id))
                  show([])
                }
              }}
            >
              Clear history
            </button>
          )}
        </div>
      </details>
      <label className="field">
        Find saved designs
        <input type="search" value={q} onChange={(e) => search(e.target.value)} />
      </label>
      {rows
        .filter((item) => item.label.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => Number(!!b.star) - Number(!!a.star))
        .map((item) => (
          <article className="savedLook" key={item.key}>
            <button className="savedThumb" onClick={() => restore(item.theme)}>
              <Mini p={{ ...p, ...item.theme }} />
              <strong>{item.label}</strong>
            </button>
            <div className="row wrap">
              <button
                aria-pressed={!!item.star}
                onClick={() => write(rows.map((v) => (v === item ? { ...v, star: !v.star } : v)))}
              >
                Favorite
              </button>
              <button onClick={() => add(item.theme, item.label + ' copy')}>Duplicate</button>
              <button onClick={() => save('Design.json', JSON.stringify(item.theme))}>Export</button>
              <button
                onClick={async () => {
                  if (await askUser.confirm('Remove this saved design?'))
                    write(rows.filter((v) => v !== item))
                }}
              >
                Remove
              </button>
            </div>
          </article>
        ))}
    </div>
  )
}
