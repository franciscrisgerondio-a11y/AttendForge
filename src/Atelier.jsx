import React, { useState } from 'react'
import { Heart, ArrowLeft, Layers, Play } from 'lucide-react'
import { Modal } from './ui.jsx'
import { catalog, buildLook } from './catalog.js'
export function Atelier({ p, record, Mini, Sample, prefs, change }) {
  const [open, setOpen] = useState(false),
    [query, search] = useState(''),
    [group, filter] = useState('All'),
    [style, tune] = useState('Any'),
    [limit, more] = useState(12),
    [view, show] = useState([]),
    [phone, size] = useState(false)
  const favorites = prefs.stars || []
  const designs = catalog.filter(
    (t) =>
      (group === 'All' || t.group === group) &&
      (style === 'Any' ||
        style === t.mode ||
        style === (t.moving ? 'Animated' : 'Static') ||
        (style === 'Low power' && t.cost === 'Low') ||
        (style === 'Favorites' && favorites.includes(t.id))) &&
      [t.group, t.name, t.layout, t.description]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  )
  function close() {
    show([])
    setOpen(false)
  }
  function apply(t) {
    record(buildLook(p, t))
    close()
  }
  return (
    <>
      <button className="catalogLaunch" onClick={() => setOpen(true)}>
        <Layers /> Explore {catalog.length} templates
      </button>
      {open && (
        <Modal title="Template library" close={close} wide>
          {view.length ? (
            <div className="stack">
              <div className="row wrap">
                <button onClick={() => show([])}>
                  <ArrowLeft /> Library
                </button>
                <button onClick={() => size(!phone)}>{phone ? 'Tablet' : 'Phone'} preview</button>
                <button onClick={() => show(view.length === 1 ? [null, ...view] : [view[1]])}>
                  {view.length === 1 ? 'Compare current' : 'Single view'}
                </button>
              </div>
              <div className={'compareGrid ' + (view.length === 1 ? 'one' : '')}>
                {view.map((t, i) => (
                  <section key={i} className="comparePane">
                    <div className="row between">
                      {t ? (
                        <select
                          aria-label={'Template ' + (i + 1)}
                          value={t.id}
                          onChange={(e) =>
                            show(
                              view.map((x, j) =>
                                i === j ? catalog.find((c) => c.id === e.target.value) : x,
                              ),
                            )
                          }
                        >
                          {catalog.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <strong>Current design</strong>
                      )}
                      {t && (
                        <button className="primary" onClick={() => apply(t)}>
                          Use template
                        </button>
                      )}
                    </div>
                    <div className={'frame dev' + (phone ? 2 : 1)}>
                      <Sample
                        key={t?.id || 'old'}
                        p={t ? buildLook(p, t) : p}
                        rid="owner"
                        large={false}
                        device={phone ? 2 : 1}
                        exit={() => show([])}
                      />
                    </div>
                  </section>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="catalogTools">
                <input
                  type="search"
                  aria-label="Find a template"
                  placeholder="Find a template…"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <select aria-label="Collection" value={group} onChange={(e) => filter(e.target.value)}>
                  {['All', ...new Set(catalog.map((t) => t.group))].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <select
                  aria-label="Template filter"
                  value={style}
                  onChange={(e) => tune(e.target.value)}
                >
                  {['Any', 'Animated', 'Static', 'Light', 'Dark', 'Low power', 'Favorites'].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </div>
              <p role="status">{designs.length} templates · Preview with your branding</p>
              <div className="catalogGrid">
                {designs.slice(0, limit).map((t) => {
                  const liked = favorites.includes(t.id),
                    design = buildLook(p, t)
                  return (
                    <div
                      className="catalogTile"
                      key={t.id}
                      data-nav={design.nav}
                      data-chart={t.chart}
                      data-moving={design.motion && t.moving}
                    >
                      <button
                        className="catalogPreview"
                        onClick={() => show([t])}
                        aria-label={'Preview ' + t.name}
                      >
                        {p.banner && <img alt="" src={p.banner} loading="lazy" />}
                        <Mini p={design} />
                      </button>
                      <div className="row between">
                        <b>{t.name}</b>
                        <button
                          aria-label={'Favorite ' + t.name}
                          aria-pressed={liked}
                          onClick={() =>
                            change({
                              stars: liked ? favorites.filter((x) => x !== t.id) : [t.id, ...favorites],
                            })
                          }
                        >
                          <Heart fill={liked ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                      <small>
                        {t.group} · {t.layout} · {t.profile} {t.moving ? '· Motion' : ''}
                      </small>
                      <div className="row">
                        <button onClick={() => show([t])}>
                          <Play /> Preview
                        </button>
                        <button onClick={() => apply(t)}>Use</button>
                      </div>
                    </div>
                  )
                })}
              </div>
              {limit < designs.length && <button onClick={() => more(limit + 12)}>Load more</button>}
            </>
          )}
        </Modal>
      )}
    </>
  )
}
