import { artwork } from './motifs.js'
// Construct each surface from fixed paints and checked colors. No imported CSS or scripts.
const svg = (w, h, body) =>
  'url("data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      w +
      '" height="' +
      h +
      '" viewBox="0 0 ' +
      w +
      ' ' +
      h +
      '">' +
      body +
      '</svg>',
  ) +
  '")'
const alpha = (c, a) =>
  c +
  Math.round(a * 255)
    .toString(16)
    .padStart(2, '0')
function texture(name, a, b, paper, ink) {
  const x = alpha(a, 0.4),
    y = alpha(b, 0.55),
    z = alpha(ink, 0.16)
  const grid =
    'linear-gradient(' +
    z +
    ' 1px,transparent 1px) 0 0 / 30px 30px,linear-gradient(90deg,' +
    z +
    ' 1px,transparent 1px) 0 0 / 30px 30px'
  const glow =
    'radial-gradient(ellipse at 14% 12%,' +
    x +
    ',transparent 62%),radial-gradient(ellipse at 88% 35%,' +
    y +
    ',transparent 58%)'
  const metal =
    'linear-gradient(120deg,' + x + ',#fff7 19%,' + y + ' 35%,#fff9 52%,' + x + ' 72%,' + y + ')'
  const grain = svg(
    110,
    110,
    '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".76" numOctaves="2" stitchTiles="stitch"/></filter><rect width="110" height="110" filter="url(#n)" opacity=".53"/>',
  )
  return (
    {
      Solid: 'none',
      Linear: 'linear-gradient(124deg,' + x + ',transparent 54%,' + y + ')',
      Radial: 'radial-gradient(ellipse at 32% 12%,' + y + ',transparent 72%)',
      Mesh:
        glow +
        ',radial-gradient(ellipse at 35% 85%,' +
        y +
        ',transparent 61%),linear-gradient(135deg,' +
        x +
        ',transparent 58%,' +
        x +
        ')',
      Aurora:
        'radial-gradient(ellipse 115% 48% at 54% -10%,transparent 41%,' +
        y +
        ' 68%,transparent 94%),radial-gradient(ellipse 130% 45% at 90% 65%,transparent 15%,' +
        x +
        ' 45%,transparent 72%),' +
        glow,
      Image: 'var(--af-img) center / cover no-repeat',
      Geometry: svg(
        190,
        160,
        '<path fill="' +
          a +
          '" d="M0 0h80L0 80z"/><circle cx="137" cy="41" r="36" fill="' +
          b +
          '"/><path fill="#1753a1" d="M74 99h66v45H74z"/><path fill="' +
          ink +
          '" d="M0 140a36 36 0 0 1 72 0z"/>',
      ),
      Paper:
        grain +
        ',repeating-linear-gradient(5deg,transparent 0 3px,' +
        alpha(b, 0.12) +
        ' 4px),linear-gradient(145deg,' +
        y +
        ',transparent)',
      Noise:
        grain +
        ',radial-gradient(ellipse at top left,' +
        x +
        ',transparent 60%),linear-gradient(130deg,' +
        y +
        ',transparent)',
      Halftone:
        'radial-gradient(' +
        a +
        ' 1.2px,transparent 1.55px) 0 0 / 8px 8px,linear-gradient(50deg,' +
        y +
        ',transparent)',
      Grid: grid,
      Animated: 'linear-gradient(110deg,' + x + ',' + y + ',' + x + ') 0 0 / 240% 240%',
      Leather:
        grain +
        ',repeating-linear-gradient(50deg,' +
        x +
        ' 0 2px,transparent 2px 5px),linear-gradient(90deg,' +
        a +
        ',' +
        b +
        ')',
      Bubbles:
        svg(
          190,
          180,
          [
            [43, 54, 32],
            [135, 103, 48],
            [34, 128, 12],
            [90, 31, 8],
          ]
            .map(
              ([x, y, r]) =>
                '<circle cx="' +
                x +
                '" cy="' +
                y +
                '" r="' +
                r +
                '" stroke="white" stroke-width="2" fill="' +
                b +
                '" fill-opacity=".38"/><circle cx="' +
                (x - r * 0.4) +
                '" cy="' +
                (y - r * 0.4) +
                '" r="' +
                r * 0.23 +
                '" fill="white"/>',
            )
            .join(''),
        ) +
        ',' +
        glow,
      Brass:
        'repeating-radial-gradient(circle at 26px 26px,' +
        y +
        ' 0 2px,transparent 3px 9px,' +
        x +
        ' 10px 12px,transparent 13px 20px) 0 0/52px 52px,' +
        metal,
      Memphis: svg(
        164,
        112,
        '<g fill="none" stroke-width="6"><path d="M10 21q9-20 21 0t21 0t21 0" stroke="' +
          a +
          '"/><path d="M100 31l32-12-7 30z" stroke="' +
          b +
          '"/><circle cx="44" cy="81" r="12" stroke="' +
          b +
          '"/><path d="M88 93l10-20 12 19 11-18 12 15" stroke="' +
          ink +
          '"/></g><circle cx="150" cy="57" r="5" fill="' +
          a +
          '"/>',
      ),
      Pixels: svg(
        96,
        96,
        '<path fill="' +
          a +
          '" d="M0 0h16v16h16v16H0zM64 64h32v32H80V80H64z"/><path fill="' +
          b +
          '" d="M48 16h16v16H48zM16 64h16v16H16z"/>',
      ),
      Deco: svg(
        72,
        72,
        '<path stroke="' +
          b +
          '" stroke-width="1.6" fill="none" d="M0 0l36 36L72 0M0 9l36 36L72 9M0 18l36 36L72 18M0 36l36 36L72 36M36 0v72M0 36L36 0l36 36"/>',
      ),
      Sunset:
        'linear-gradient(transparent 47%,' +
        x +
        ' 82%),radial-gradient(circle at 70% 20%,#ffd376 0 5%,' +
        b +
        ' 11%,transparent 12%),' +
        grid +
        ',linear-gradient(' +
        b +
        ',' +
        a +
        ' 50%,transparent)',
      Lattice:
        'repeating-linear-gradient(45deg,' +
        y +
        ' 0 1px,transparent 1px 22px),repeating-linear-gradient(-45deg,' +
        x +
        ' 0 1px,transparent 1px 22px)',
      Waves:
        'repeating-radial-gradient(ellipse 120% 46% at 75% 88%,transparent 17%,' +
        x +
        ' 31%,#fff7 33%,' +
        y +
        ' 37%,transparent 53%),' +
        glow,
      Scanlines:
        'repeating-linear-gradient(0deg,transparent 0 3px,' + z + ' 3px 4px),' + grid + ',' + glow,
      Chrome: metal,
      Collage:
        svg(
          150,
          95,
          '<path fill="' +
            b +
            '" d="M0 0h100l-20 68L0 84z"/><path fill="' +
            a +
            '" fill-opacity=".65" d="M120 0h30v76L85 62z"/><path stroke="white" stroke-width="8" d="M52 42l43-16"/>',
        ) +
        ',' +
        grain,
    }[name] || 'none'
  )
}
const radius = {
  Rounded: '10px',
  Square: '2px',
  Pill: '40px',
  Sharp: '0px',
  Slight: '5px',
  Large: '16px',
  'Circle icons': '10px',
  Beveled: '3px',
  'Cut corners': '0px',
}
const family = {
  Inter: 'Inter,Arial,sans-serif',
  System: 'system-ui,sans-serif',
  Serif: 'Georgia,serif',
  Fraunces: 'AFEditorial,Georgia,serif',
  'Plex Mono': 'AFMono,monospace',
  Pixel: 'AFPixel,monospace',
}
export function paint(p, d, c) {
  const { primary: a, secondary: b, paper, ink, p1, p2, muted, page, dark, high, id } = c
  const shadow = {
    None: 'none',
    Subtle: '0 3px 12px #19254a0c',
    Strong: '0 12px 32px #09133232',
    Soft: '-5px -5px 15px ' + (dark ? '#ffffff0e' : '#ffffffcb') + ',6px 7px 14px #09163328',
    Clay:
      'inset 3px 4px 6px #fff5,inset -4px -5px 12px ' +
      alpha(a, 0.14) +
      ',0 7px 0 ' +
      alpha(a, 0.18) +
      ',0 11px 21px ' +
      alpha(a, 0.15),
    Pressed: 'inset 2px 3px 7px #07102325,inset -3px -3px 9px #fff3',
    Hard: '4px 4px 0 ' + (id === 'riso' ? b : ink),
    Neon: '0 0 16px ' + alpha(b, 0.27),
    Raised: '0 2px 3px #1b193126,0 7px 16px #14133417',
  }
  const border = p.border
  const edge =
    {
      Bold: ink,
      Pixel: ink,
      Glow: high,
      Decorative: high,
      Double: high,
      Medium: p1,
      Dotted: p1,
      Dashed: p1,
      Embossed: high,
    }[border] || alpha(ink, 0.2)
  const lineStyle =
    { Double: 'double', Dotted: 'dotted', Dashed: 'dashed', Embossed: 'ridge' }[border] || 'solid'
  const lineWidth =
    border === 'None'
      ? 0
      : Math.max(
          d.stroke,
          ['Bold', 'Double', 'Embossed'].includes(border)
            ? 3
            : ['Medium', 'Pixel'].includes(border)
              ? 2
              : 1,
        )
  const grad = 'linear-gradient(120deg,' + a + ',' + p2 + ')'
  const faces = {
    Outline: [ink, paper, '2px solid ' + p1],
    Ghost: [p1, paper, '1px dashed ' + p1],
    Soft: [ink, 'color-mix(in srgb,' + p1 + ' 10%,' + paper + ')', '1px solid ' + edge],
    'Thick outline': [ink, paper, '3px solid ' + ink],
    Gradient: ['white', grad],
    Elevated: ['white', a, null, shadow.Raised],
    Glass: [
      'white',
      'linear-gradient(170deg,' + p2 + ',' + a + ' 55%)',
      null,
      'inset 0 2px 0 #fffa,0 3px 16px ' + alpha(a, 0.28),
    ],
    Neumorphic: [ink, paper, '1px solid ' + edge, shadow.Soft],
    Clay: [
      'white',
      a,
      null,
      'inset 2px 3px 3px #fff3,inset -3px -4px 4px #0002,0 4px 0 ' + alpha(a, 0.33),
    ],
    Neon: [p1, paper, '2px solid ' + p1, '0 0 11px ' + alpha(b, 0.5)],
    Pixel: ['white', a, '2px solid ' + ink, '3px 3px 0 ' + ink],
    'Hard shadow': ['white', a, '2px solid ' + ink, '3px 3px 0 ' + ink],
    Metallic: [
      '#192338',
      'linear-gradient(#fafafa,#cdd5df 47%,#aebdce 51%,#f2f3ff)',
      '1px solid #8590a2',
      shadow.Raised,
    ],
    Embossed: ['white', a, null, 'inset 0 2px 0 #fff6,inset 0 -3px 0 #0004,0 2px 3px #0003'],
  }
  const [fg, face, borderRule, bs] = faces[p.buttons] || ['white', a]
  const cover = texture(d.background, a, b, paper, ink)
  const title = family[p.font]
  const drawing = artwork(id === 'original' ? 'flat2' : id, p1, b, ink, paper)
  const rail = [
    'flat',
    'tactile',
    'swiss',
    'material',
    'maximal',
    'aero',
    'riso',
    'future',
    'pixel',
    'bauhaus',
    'pop',
  ].includes(id)
  const bgPower = d.intensity / 100
  const vars = {
    '--accent': a,
    '--af-link': p1,
    '--af-alt': high,
    '--ink': ink,
    '--muted': muted,
    '--line': alpha(ink, dark ? 0.22 : 0.15),
    '--page': page,
    '--paper': paper,
    '--af-b': b,
    '--af-edge': edge,
    '--af-bg': cover,
    '--af-mix': String(bgPower),
    '--af-art': drawing ? svg(216, 68, drawing) : 'none',
    '--af-rail': rail ? a : paper,
    '--af-rail-text': rail ? '#ffffff' : muted,
    '--af-current': rail ? '#ffffff' : a,
    '--af-current-text': rail ? a : '#ffffff',
    '--af-companion': p2,

    '--af-shadow': shadow[p.shadow],
    '--shadow': shadow[p.shadow],
    '--af-face': face,
    '--af-fg': fg,
    '--af-bline': borderRule || '1px solid transparent',
    '--af-bshadow': bs || 'none',
    '--af-line': lineWidth + 'px ' + lineStyle + ' ' + edge,
    '--curve': p.radius + 'px',
    '--btn': radius[p.shape],
    '--af-font': title,
    '--af-body': ['Fraunces', 'Pixel'].includes(p.font) ? family.Inter : title,
    '--af-weight': String(d.weight),
    '--af-kern': d.tracking + 'px',
    '--af-scale': String(d.scale / 100),
    '--af-speed': (p.motion ? d.speed : 0) + 'ms',
    '--af-blur': d.blur + 'px',
    '--af-fill': d.opacity + '%',
    '--af-bars':
      d.chart === 'Gradient'
        ? 'linear-gradient(140deg,' + p1 + ',' + high + ')'
        : d.chart === 'Striped'
          ? 'repeating-linear-gradient(45deg,' + p1 + ' 0 4px,' + high + ' 4px 7px)'
          : p1,
    '--af-chart-r': d.chart === 'Square' ? '0' : d.chart === 'Pill' ? '60px' : '5px',
    '--gap': p.spacing === 'Compact' ? '10px' : p.spacing === 'Spacious' ? '24px' : '18px',
    '--af-display': p.font === 'Pixel' ? '0.71' : '1',
    '--af-fontSize': p.font === 'Pixel' ? '13px' : '16px',
  }
  const attrs = {
    'data-skin': id,
    'data-script': p.font,
    'data-bg': d.background,
    'data-icons': d.icons,
    'data-navlabel': d.navIcons,
    'data-badge': d.badges,
    'data-dialog': d.dialog,
    'data-hover': d.hover,
    'data-shape': p.shape,
    'data-edge': border,
    'data-bento': String(d.grid),
    'data-field': p.inputStyle,
    'data-weight': p.density,
    'data-row': p.table,
  }
  return { vars, attrs }
}
