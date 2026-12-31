import React, { useState } from 'react'
const labels = ['Totals', 'Attendance trend', 'Groups', 'Below target', 'Individual details']
export function Ordered({ p, children }) {
  const list = []
  React.Children.forEach(children, (x) => list.push(x))
  const easy = p.appearance?.easy || p.studio?.easy || {}
  return (
    <div className="afDash">
      {(easy.layers || [0, 1, 2, 3, 4]).map((n) => (
        <React.Fragment key={n}>{list[n]}</React.Fragment>
      ))}
    </div>
  )
}
export function Layers({ p, patch }) {
  const e = p.studio.easy || {},
    order = e.layers || [0, 1, 2, 3, 4]
  const drag = React.useRef(null)
  function move(i, j) {
    if (i == null || i === j || j < 0 || j >= order.length) return
    const layers = [...order]
    layers.splice(j, 0, ...layers.splice(i, 1))
    patch({ easy: { ...e, layers } }, { screen: 'Overview' })
  }
  return (
    <details className="card">
      <summary>Overview layers</summary>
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
            <div className="row between">
              <span>⠿ {labels[n]}</span>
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
