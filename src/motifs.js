// Original vector accents. The exporter embeds the chosen shapes as small local images.
// Colors come from validated, resolved values. No user-supplied markup is accepted.
export function motif(id, a, b, ink, paper) {
  const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
  const path = (d, c, attr = '') => '<path d="' + d + '" fill="' + c + '" ' + attr + '/>'
  const line = (d, c, w = 2, attr = '') =>
    path(d, 'none', 'stroke="' + c + '" stroke-width="' + w + '" ' + attr)
  const dot = (x, y, r, c, attr = '') =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '" ' + attr + '/>'
  const ring = (x, y, r, c, w = 2) => dot(x, y, r, 'none', 'stroke="' + c + '" stroke-width="' + w + '"')
  const rect = (x, y, w, h, c, r = 0, attr = '') =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    c +
    '" ' +
    attr +
    '/>'
  const turn = (degs, x, y, s) => '<g transform="rotate(' + degs + ' ' + x + ' ' + y + ')">' + s + '</g>'
  const group = (body, alpha) => '<g opacity="' + alpha + '">' + body + '</g>'
  const range = (sun, far, near) =>
    dot(145, 21, 18, sun) +
    path('M10 58L65 13 90 36 118 20 170 58Z', far) +
    path('M51 58L106 25 128 40 162 24 204 58Z', near)
  const star = (x, y, c) =>
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ')">' +
    path('M0-13Q2 -2 11 0Q2 1 0 13Q-2 2 -11 0Q-2 -2 0 -13', c) +
    '</g>'
  const glob = (x, y, r, c) =>
    dot(x, y, r, c) +
    dot(x, y, r, 'url(#pearl)') +
    dot(x - r * 0.3, y - r * 0.4, r * 0.16, '#fff', 'opacity=".88"')
  const gear = (x, y, r, c) =>
    seq(12, (i) => turn(i * 30, x, y, rect(x - 3, y - r - 5, 6, 9, c, 1))) +
    ring(x, y, r - 3, c, 7) +
    ring(x, y, 5, c, 3) +
    seq(6, (i) => turn(i * 60, x, y, rect(x - 1.5, y - r + 3, 3, r - 8, c)))
  const stripe = (x, c) => path('M' + x + ' 57l29-46h12l-29 46Z', c)
  const g = 'url(#blend)'
  switch (id) {
    case 'tactile':
      return (
        rect(11, 11, 194, 46, a, 8) +
        rect(15, 15, 186, 38, 'none', 6, 'stroke="' + paper + '" stroke-dasharray="4 3"') +
        seq(5, (i) => ring(40 + i * 34, 34, 7, b, 4) + dot(40 + i * 34, 34, 4, ink))
      )
    case 'soft':
      return seq(
        3,
        (i) =>
          dot(65 + i * 43, 36, 17, ink, 'opacity=".10"') +
          dot(61 + i * 43, 31, 17, '#fff', 'opacity=".52"') +
          dot(63 + i * 43, 33, 16, paper) +
          dot(63 + i * 43, 33, 6, i === 1 ? a : b),
      )
    case 'clay':
      return (
        turn(-20, 68, 37, rect(35, 21, 60, 31, a, 16) + rect(35, 21, 60, 31, 'url(#pearl)', 16)) +
        glob(115, 27, 23, b) +
        turn(
          21,
          159,
          39,
          rect(140, 22, 38, 34, '#f6c254', 11) + rect(140, 22, 38, 34, 'url(#pearl)', 11),
        )
      )
    case 'glass':
      return seq(4, (i) =>
        turn(
          -22,
          54 + i * 36,
          34,
          rect(
            30 + i * 36,
            11,
            55,
            46,
            i % 2 ? a : b,
            9,
            'opacity=".65" stroke="white" stroke-width="2"',
          ) + line('M' + (38 + i * 36) + ' 18h32', '#ffffff', 3, 'opacity=".5"'),
        ),
      )
    case 'frost':
      return group(
        seq(5, (i) => ring(106, 34, 7 + i * 6, a, 1.6) + ring(60 + i * 24, 34, 12, b, 1)),
        0.58,
      )
    case 'liquid':
      return (
        path('M25 35C63-26 109 57 146 14S222 77 150 51S73 83 25 35', g) +
        glob(118, 33, 21, '#90a9ff') +
        glob(53, 15, 9, b) +
        glob(185, 40, 13, b)
      )
    case 'flat':
      return rect(31, 13, 43, 43, b) + dot(108, 34, 23, a) + path('M139 56L164 11 190 56Z', ink)
    case 'flat2':
      return seq(
        4,
        (i) =>
          rect(36 + 36 * i, 12 + 6 * (i % 2), 33, 36, a, 7, 'opacity=".2"') +
          rect(36 + 36 * i, 8 + 6 * (i % 2), 33, 36, g, 7),
      )
    case 'material':
      return (
        dot(108, 34, 31, b) +
        rect(24, 17, 168, 34, a, 17) +
        dot(174, 34, 11, paper) +
        line('M49 34h37M49 27h24M49 41h18', paper, 3, 'stroke-linecap="round"')
      )
    case 'minimal':
      return line('M35 34H181', ink, 1) + dot(141, 34, 4, ink)
    case 'swiss':
      return (
        group(
          seq(6, (i) => line('M' + (12 + 38 * i) + ' 5V63', ink, 1)),
          0.3,
        ) +
        rect(12, 9, 74, 20, ink) +
        dot(126, 35, 26, a) +
        rect(166, 36, 36, 24, a)
      )
    case 'bento':
      return (
        rect(22, 6, 64, 56, a, 12) +
        rect(92, 6, 103, 24, b, 10) +
        rect(92, 36, 31, 26, a, 8) +
        rect(129, 36, 66, 26, ink, 9)
      )
    case 'luxe':
      return (
        line('M10 34H206', b, 1) +
        seq(3, (i) =>
          turn(
            45,
            73 + 35 * i,
            34,
            rect(58 + 35 * i, 19, 30, 30, paper, 0, 'stroke="' + b + '" stroke-width="1.5"'),
          ),
        ) +
        star(108, 34, b)
      )
    case 'brutal':
      return seq(22, (i) => rect(19 + i * 8, 10, i % 4 === 0 ? 7 : i % 3 === 1 ? 2 : 4, 48, ink))
    case 'neo':
      return seq(3, (i) =>
        turn(
          [10, -8, 12][i],
          56 + i * 53,
          34,
          rect(39 + i * 53, 15, 42, 46, ink, 2) +
            rect(35 + i * 53, 10, 42, 46, [b, a, paper][i], 2, 'stroke="' + ink + '" stroke-width="4"'),
        ),
      )
    case 'bauhaus':
      return (
        rect(24, 9, 49, 49, '#1555a4') +
        dot(110, 34, 26, '#db3830') +
        path('M142 58L168 8 194 58Z', '#f9bf27') +
        path('M24 9Q73 9 73 58H24Z', ink)
      )
    case 'maximal':
      return (
        seq(12, (i) => turn(30 * i, 108, 34, rect(103, 2, 10, 30, i % 2 ? a : b, 5))) +
        dot(108, 34, 10, ink) +
        seq(3, (i) => ring(45, 34, 10 + i * 7, b, 3)) +
        star(170, 34, b) +
        star(193, 16, ink)
      )
    case 'pop':
      return (
        group(
          seq(64, (i) => dot(10 + (i % 16) * 13, 13 + 14 * Math.floor(i / 16), 3, a)),
          0.65,
        ) +
        path(
          'M54 14L90 19 109 3 120 19 164 10 149 33 174 48 126 47 112 63 96 48 49 55 67 33Z',
          b,
          'stroke="' + ink + '" stroke-width="3"',
        ) +
        path('M113 12L89 36H106L96 55 127 28H110Z', a)
      )
    case 'memphis':
      return (
        ring(46, 32, 19, b, 8) +
        line('M80 15l10 25 14-20 11 25 15-19', a, 6) +
        turn(17, 170, 30, path('M146 55L168 9 194 55Z', b)) +
        seq(4, (i) => dot(90 + i * 14, 58, 3, ink))
      )
    case 'riso':
      return (
        group(dot(79, 34, 30, b) + dot(124, 34, 30, a), 0.8) +
        seq(8, (i) => line('M' + (132 + i * 7) + ' 55l20 -42', a, 3))
      )
    case 'y2k':
      return (
        glob(107, 34, 27, a) +
        turn(
          -12,
          107,
          34,
          '<ellipse cx="107" cy="34" rx="74" ry="12" stroke="' + b + '" stroke-width="5" fill="none"/>',
        ) +
        star(43, 17, a) +
        star(178, 50, b)
      )
    case 'aero':
      return (
        path('M4 42Q57 3 110 33T212 19 Q158 77 100 48T4 42', g) +
        glob(101, 28, 24, b) +
        glob(63, 49, 12, a) +
        glob(153, 18, 14, a)
      )
    case 'cyber':
      return (
        seq(5, (i) => stripe(15 + i * 18, i === 2 ? a : b)) +
        line('M131 11h57l15 15v27h-75', a, 3) +
        line('M129 27h48m-55 11h31', b, 4)
      )
    case 'core':
      return (
        seq(3, (i) => ring(106, 34, 10 + i * 9, b, 1)) +
        line('M15 34h182M106 2v64M46 14H24v12m0 16v12h22M167 14h21v12m0 16v12h-21', a, 2) +
        dot(106, 34, 4, b)
      )
    case 'wave':
      return (
        dot(110, 32, 29, g) +
        seq(5, (i) => rect(76, 30 + i * 6, 66, i * 0.7 + 1, paper)) +
        line('M5 54L41 28 89 56 152 18 170 43 192 32 211 52', b, 3)
      )
    case 'vapor':
      return (
        seq(4, (i) =>
          rect(
            24 + i * 37,
            8 + i * 5,
            53,
            34,
            i % 2 ? a : b,
            0,
            'stroke="' + paper + '" stroke-width="2"',
          ),
        ) +
        dot(157, 23, 17, '#f99bb8') +
        line('M45 51h85m-100 7h85', ink, 2)
      )
    case 'future':
      return (
        seq(5, (i) =>
          turn(
            -26,
            108,
            34,
            '<ellipse cx="108" cy="34" rx="' +
              (59 - i * 10) +
              '" ry="' +
              (16 - i * 2) +
              '" stroke="' +
              (i % 2 ? a : b) +
              '" stroke-width="2.5" fill="none"/>',
          ),
        ) +
        dot(107, 34, 8, a) +
        star(171, 45, b)
      )
    case 'pixel':
      return seq(
        3,
        (i) =>
          '<g transform="translate(' +
          (28 + 57 * i) +
          ' 13)">' +
          path('M6 0h12v6h6V0h12v6h6v18h-6v6h-6v6h-6v6h-6v-6h-6v-6H6v-6H0V6h6Z', i === 2 ? b : a) +
          rect(6, 6, 6, 6, paper) +
          '</g>',
      )
    case 'deco':
      return (
        seq(11, (i) => line('M108 59L' + (18 + 18 * i) + ' ' + (5 + Math.abs(i - 5) * 7), b, 2)) +
        line('M15 51H54L108 6 162 51H201M15 59H56L108 16 160 59H201', b, 2) +
        dot(108, 54, 8, b)
      )
    case 'steam':
      return gear(60, 35, 19, b) + gear(108, 29, 24, a) + gear(153, 40, 16, b)
    case 'scrap':
      return (
        turn(-9, 76, 36, rect(27, 13, 93, 47, b, 2) + line('M42 26H99M42 35H90M42 44H78', paper, 2)) +
        turn(
          6,
          145,
          34,
          rect(107, 7, 72, 54, ink) + rect(111, 11, 64, 46, paper) + dot(144, 34, 17, a),
        ) +
        turn(-12, 140, 11, rect(123, 5, 35, 12, '#ebc395'))
      )
    case 'paper':
      return range('#dc8b64', b, a) + line('M61 61h115', ink, 1)
    case 'mesh':
      return seq(5, (i) => group(dot(51 + i * 29, 34 + Math.sin(i * 2) * 8, 24, g), 0.72))
    case 'aurora':
      return seq(8, (i) =>
        line(
          'M4 ' + (38 + i * 3) + 'Q52 ' + (-17 + i * 5) + ' 108 ' + (29 + i * 4) + 'T210 ' + (7 + i * 3),
          g,
          2,
        ),
      )
    default:
      return ''
  }
}
export function artwork(id, a, b, ink, paper) {
  const body = motif(id, a, b, ink, paper)
  if (!body) return ''
  return (
    '<defs><linearGradient id="blend" x2="1" y2="1"><stop stop-color="' +
    b +
    '"/><stop offset="1" stop-color="' +
    a +
    '"/></linearGradient><radialGradient id="pearl" cx=".32" cy=".23" r=".84"><stop stop-color="white" stop-opacity=".8"/><stop offset=".58" stop-color="white" stop-opacity=".04"/><stop offset="1" stop-color="#232244" stop-opacity=".25"/></radialGradient></defs>' +
    body
  )
}
