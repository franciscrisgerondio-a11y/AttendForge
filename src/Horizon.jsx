import React, { useRef, useState, useEffect } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sunrise,
  Moon,
  Sun,
  Sunset,
  Settings2,
  Bell,
} from 'lucide-react'
import { Modal } from './ui.jsx'

const colors = ['#006856', '#4f458e', '#a03e26', '#155584', '#8f364f', '#256345']
const designs = [
  // A stack of folded pages
  <g>
    <path fill="#ffce70" d="m6 33 22-10 22 10-22 12Z" />
    <path fill="#91d5ce" d="m6 26 22-10 22 10-22 12Z" />
    <path fill="ivory" d="M7 14q10-3 20 5v14Q17 25 7 28ZM49 14q-10-3-20 5v14q10-8 20-5Z" />
    <path fill="#ffad46" d="m34 16 6-2v11l-3-1-3 4Z" />
  </g>,
  <g>
    <circle cx="36" cy="19" r="10" fill="#ffcf6e" />
    <path fill="#fff7e6" d="M6 42 22 12 39 42Z" />
    <path fill="#99dece" d="M15 42 34 25 50 42Z" />
    <path fill="#35a69a" d="M6 42 18 22 29 42Z" />
  </g>,
  <g>
    <path fill="#ffe29b" d="M28 4 34 22 52 28 34 34 28 52 22 34 4 28 22 22Z" />
    <path fill="#fff" d="m11 11 17 9 17-9-9 17 9 17-17-9-17 9 9-17Z" />
    <circle cx="28" cy="28" r="7" fill="#ed963c" />
  </g>,
  <g>
    <circle cx="17" cy="18" r="7" fill="#ffcf6e" />
    <path fill="#fff" d="M28 6 9 34H28Z" />
    <path fill="#ffcc75" d="M31 13 46 34H31Z" />
    <path fill="#87ddce" d="M6 37H50L40 45H15Z" />
  </g>,
  <g>
    <circle cx="28" cy="28" r="11" fill="#ffd36b" />
    {[35, -35].map((a) => (
      <ellipse
        key={a}
        cx="28"
        cy="28"
        rx="24"
        ry="10"
        fill="none"
        stroke="ivory"
        strokeWidth="2"
        transform={'rotate(' + a + ' 28 28)'}
      />
    ))}
    <circle cx="43" cy="14" r="4" fill="#78dfc4" />
  </g>,
  <g>
    {[0, 60, 120, 180, 240, 300].map((a, i) => (
      <path
        key={a}
        fill={['#ffe4a0', '#8ae3ce', '#fff'][i % 3]}
        transform={'rotate(' + a + ' 28 28)'}
        d="M28 27Q13 16 28 5Q38 18 28 27"
      />
    ))}
  </g>,
  <g>
    <path fill="#ffe19c" d="M9 14h10v29H9zm13-6h10v35H22z" />
    <path fill="#b6e8d8" d="M32 15l9-3 9 28-9 3z" />
    <path stroke="#683823" strokeWidth="2" d="M11 33h6m7-18h6m8 6 4-1" />
  </g>,
  <g>
    <path fill="#ffcd69" d="m19 15 25-6v24h-4V19l-17 4v14h-4z" />
    <ellipse fill="ivory" cx="15" cy="38" rx="8" ry="6" />
    <ellipse fill="#7ee0cd" cx="36" cy="33" rx="8" ry="6" />
  </g>,
  <g>
    <path fill="#ffe4a0" d="M9 12h38v34H9Z" />
    <path fill="#f29657" d="M9 12h38v11H9Z" />
    <path stroke="white" strokeWidth="4" strokeLinecap="round" d="M18 8v8M38 8v8" />
    <path fill="none" stroke="#0c6157" strokeWidth="4" d="m19 33 6 5 12-12" />
  </g>,
]
function index(item) {
  const title = item.title.toLowerCase()
  const n = [
    /class|grade|school|academ|book|educat/,
    /hike|camp(?!us)|outdoor|sport/,
    /faculty|meet|staff/,
    /sail|swim|ocean/,
    /stem|scien|robot|tech/,
    /garden|volunteer|nature/,
    /library|research|reading/,
    /music|choir|band|theatre/,
    /event|seminar|conference|workshop/,
  ].findIndex((r) => r.test(title))
  return n >= 0
    ? n
    : Array.from(item.tid).reduce((a, c) => (31 * a + c.charCodeAt(0)) % 997, 0) % designs.length
}
function brand(item) {
  return /^#[0-9a-f]{6}$/i.test(item.brand) ? item.brand : colors[index(item) % colors.length]
}
export function Crest({ item }) {
  const [broken, fail] = useState(null)
  return (
    <span className="afIcon crest" aria-hidden="true" style={{ '--tint': brand(item) }}>
      {item.logo && item.logo !== broken ? (
        <img alt="" src={item.logo} onError={() => fail(item.logo)} />
      ) : (
        <svg viewBox="0 0 56 56">
          <path d="M0 0H56L0 48Z" fill="#ffffff19" />
          {designs[index(item)]}
        </svg>
      )}
    </span>
  )
}
