import React, { useState } from 'react'
const labels = ['Totals', 'Attendance trend', 'Groups', 'Below target', 'Individual details']
export function Ordered({ p, children }) {
  const list = []
  React.Children.forEach(children, (x) => list.push(x))
  const easy = p.appearance?.easy || p.studio?.easy || {}
  const frame = React.useRef()
  const [phone, setPhone] = useState(false)
  React.useLayoutEffect(() => {
    const parent = frame.current.parentElement
    const measure = () => setPhone(parent.clientWidth <= 600)
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(parent)
    return () => observer.disconnect()
  }, [])
  const order = (phone && easy.mobileLayers) || easy.layers || [0, 1, 2, 3, 4]
  const hide = (phone && easy.mobileHidden) || easy.wideHidden || []
  return (
    <div className="afDash" ref={frame} data-columns={phone ? 1 : easy.columnCount}>
      {order
        .filter((n) => !hide.includes(n))
        .map((n) => (
          <React.Fragment key={n}>{list[n]}</React.Fragment>
        ))}
    </div>
  )
}
export function Layers({ p, patch, director }) {
  const [mobile, phone] = useState(false)
  const key = mobile ? 'mobileLayers' : 'layers'
  const hidden = mobile ? 'mobileHidden' : 'wideHidden'
  const e = p.studio.easy || {}
  const hide = e[hidden] || (mobile && e.wideHidden) || []
  const update = (diff) => patch({ easy: { ...e, ...diff } }, { screen: 'Overview' })
  const order = e[key] || e.layers || [0, 1, 2, 3, 4]
  const drag = React.useRef(null)
  function move(i, j) {
    if (i == null || j < 0 || j >= order.length || i === j || j < 0 || j >= order.length) return
    const layers = [...order]
    layers.splice(j, 0, ...layers.splice(i, 1))
    update({ [key]: layers })
  }
  return (
    <details className="card">
      <summary>Overview layers</summary>
      <div className="stack">
        <div className="partTabs">
          {['Wide', 'Phone'].map((name, i) => (
            <button
              key={name}
              aria-pressed={mobile === !!i}
              onClick={() => {
                phone(!!i)
                director?.show('Overview')
                director?.device?.(i ? 'Phone' : 'Desktop')
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {!mobile && (
          <label className="field">
            Dashboard columns
            <select
              value={e.columnCount || 0}
              onChange={(ev) => update({ columnCount: +ev.target.value })}
            >
              <option value="0">Theme default</option>
              <option value="1">Single column</option>
              <option value="2">Two when space allows</option>
            </select>
          </label>
        )}
        <small>
          Phone rules apply when the dashboard has 600 px or less. Phone inherits wide settings until
          customized.
        </small>
        <button
          onClick={() => {
            const next = { ...e }
            delete next[key]
            delete next[hidden]
            if (!mobile) delete next.columnCount
            patch({ easy: next }, { screen: 'Overview' })
          }}
        >
          {mobile ? 'Use wide order and visibility' : 'Restore standard layout'}
        </button>
      </div>
      <p>
        Drag a row or use the arrows to arrange dashboard sections. Staff see only sections allowed by
        their role.
      </p>
      <ol>
        {order.map((n, i) => (
          <li
            key={n}
            draggable
            onDragStart={(ev) => {
              drag.current = i
              ev.dataTransfer.setData('text/plain', labels[n])
            }}
            onDragOver={(ev) => ev.preventDefault()}
            onDragEnd={() => (drag.current = null)}
            onDrop={(ev) => {
              ev.preventDefault()
              move(drag.current, i)
              drag.current = null
            }}
          >
            <div className="row between wrap">
              <label>
                ⠿{' '}
                <input
                  type="checkbox"
                  aria-label={'Show ' + labels[n]}
                  checked={!hide.includes(n)}
                  disabled={hide.length >= 4 && !hide.includes(n)}
                  onChange={() =>
                    update({ [hidden]: hide.includes(n) ? hide.filter((v) => v !== n) : [...hide, n] })
                  }
                />{' '}
                {labels[n]}
              </label>
              <div className="row">
                <button
                  disabled={!i}
                  aria-label={'Move ' + labels[n] + ' up'}
                  onClick={() => move(i, i - 1)}
                >
                  ↑
                </button>
                <button
                  disabled={i === order.length - 1}
                  aria-label={'Move ' + labels[n] + ' down'}
                  onClick={() => move(i, i + 1)}
                >
                  ↓
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </details>
  )
}
