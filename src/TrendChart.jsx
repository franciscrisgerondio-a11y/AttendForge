import React, { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export function TrendChart({ points, percentage = false, label }) {
  const plot = useRef(null)
  const [width, resize] = useState(0)
  const [offset, move] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width))
    observer.observe(plot.current)
    return () => observer.disconnect()
  }, [])

  // Keep the scale stable as the user pages through dates.
  const peak = Math.max(1, ...points.map(([, value]) => value ?? 0))
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(peak / 4)))
  const step = percentage ? 25 : unit * [1, 2, 5, 10].find((n) => n * unit * 4 >= peak)
  const intervals = percentage ? 4 : Math.ceil(peak / step)
  const ceiling = step * intervals
  const size = Math.max(41, String(ceiling).length * 8 + 10)
  const count = Math.max(1, Math.floor(width / size))
  const last = Math.max(0, points.length - count)
  const start = Math.max(0, last - offset)
  const format = (value) => (value == null ? '—' : value + (percentage ? '%' : ''))

  return (
    <section className="trendFigure" aria-label={label} style={{ paddingInlineStart: size }}>
      <div className="chart trendPlot" ref={plot}>
        {points.slice(start, start + count).map(([date, value]) => (
          <div key={date} title={date + ' · ' + (value == null ? 'No eligible credits' : format(value))}>
            <small>{format(value)}</small>
            <b style={{ height: ((value ?? 0) / ceiling) * 100 + '%' }} />
            <small>
              <time dateTime={date}>{date.slice(5)}</time>
            </small>
          </div>
        ))}
        {Array.from({ length: intervals + 1 }, (_, i) => (
          <span
            key={i}
            className="trendTick"
            aria-hidden="true"
            style={{ bottom: 'calc(24px + var(--plot-height) * ' + i / intervals + ')' }}
          >
            <small>{format(i * step)}</small>
          </span>
        ))}
      </div>
      {last > 0 && (
        <div className="trendNav">
          <button
            type="button"
            aria-label="Earlier dates"
            disabled={!start}
            onClick={() => move(Math.min(last, last - start + count))}
          >
            <ChevronLeft />
          </button>
          <small aria-live="polite">
            {start + 1}–{start + count} / {points.length}
          </small>
          <button
            type="button"
            aria-label="Later dates"
            disabled={start === last}
            onClick={() => move(Math.max(0, last - start - count))}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  )
}
