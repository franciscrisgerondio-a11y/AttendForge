// Only include the selected styles' custom rules in a generated tracker.
const rules = {
  swiss:
    '[data-skin="swiss"] h1{text-transform:uppercase} [data-skin="swiss"] .trackerHeading {border-inline:0;border-top:5px solid var(--af-link)} ',
  brutal:
    '[data-skin="brutal"] h1{text-transform:uppercase} [data-skin="brutal"] .stats strong{font-family:monospace} ',
  core: '[data-skin="core"] h1{text-transform:uppercase} ',
  cyber: '[data-skin="cyber"] h1{text-transform:uppercase} ',
  bauhaus:
    '[data-skin="bauhaus"] .stats .card:nth-child(2) .metric {border-radius:50%;background:#fdd348;color:#14233b} [data-skin="bauhaus"] .stats .card:nth-child(3) .metric {border-radius:0;background:#1753a1;color:white} [data-skin="bauhaus"] .stats .card:nth-child(4) .metric {background:#ac281b;color:white} ',
  pop: '[data-skin="pop"] h1 {font-style:italic;text-transform:uppercase;text-shadow:2px 2px var(--af-b)} ',
  tactile:
    '[data-skin="tactile"] .trackerHeading{outline:1px dashed var(--af-alt);outline-offset:-6px} ',
  scrap:
    '[data-skin="scrap"] .stats .card {position:relative} [data-skin="scrap"] .stats .card::after{content:"";position:absolute;inset:-5px 22% auto auto;width:42%;height:11px;background:#e8c796ab;transform:rotate(-5deg);pointer-events:none} ',
  paper: '[data-skin="paper"][data-shape="Large"] .card{border-radius:18px 27px 17px 24px} ',
  deco: '[data-skin="deco"] h1{color:var(--af-alt)} ',
  luxe: '[data-skin="luxe"] h1{color:var(--af-alt)} ',
  steam:
    '[data-skin="steam"] .card {background-image:radial-gradient(circle at 7px 7px,var(--af-alt) 2px,transparent 3px),radial-gradient(circle at calc(100% - 7px) 7px,var(--af-alt) 2px,transparent 3px)} ',
  liquid:
    '[data-skin="liquid"][data-quality="Full"] .card {box-shadow:inset 1px 2px 0 #fffa,inset -2px -2px 4px #a0d5ff55,var(--surface)} ',
  pixel: '[data-skin="pixel"] .stats strong {font-family:monospace} ',
  riso: '[data-skin="riso"] h1{text-shadow:1px 1px color-mix(in srgb,var(--af-b) 50%,transparent)} ',
}
// Small component differences carry through to every page, regardless of the backdrop.
const components = {
  tactile: {
    'aside nav .current': 'box-shadow:inset 0 -3px 0 #0003',
    '.gate>.card, .filters': 'outline:1px dashed var(--af-alt);outline-offset:-6px',
    '.metric': 'border-radius:50%;border:2px double var(--af-alt)',
  },
  soft: {
    '.filters input, .filters select, .gate input, .metric':
      'box-shadow:inset 2px 2px 5px #12243d24,inset -2px -2px 5px #ffffff50;border-color:transparent',
    'aside nav button.current':
      'background:var(--tint);color:var(--af-link);box-shadow:inset 3px 3px 7px #06142b2b,inset -3px -3px 8px #ffffff59',
  },
  clay: {
    '.metric':
      'border-radius:50%;box-shadow:inset 1px 2px 3px #fff8,inset -1px -3px 4px #36397026,0 3px 0 #49359424',
    'aside nav button.current': 'box-shadow:inset 0 -3px 0 #0002,inset 0 2px 0 #fff5',
    '.stats strong': 'font-weight:800',
  },
  glass: {
    '.trackerHeading,.filters': 'background-color:var(--panel);border-color:#ffffff70',
    'aside nav button.current':
      'background-image:linear-gradient(112deg,var(--accent),var(--af-companion))',
    '.metric': 'border:1px solid #ffffffb0',
  },
  frost: {
    '.trackerHeading, .gate>.card, .filters': 'border-bottom:2px solid var(--af-b)',
    'aside nav button.current': 'box-shadow:inset 4px 0 var(--af-b)',
    '.card h3': 'color:var(--af-link)',
  },
  liquid: {
    '.trackerHeading, .filters':
      'background:linear-gradient(120deg,var(--paper),var(--tint));border:1px solid color-mix(in srgb,var(--af-b) 65%,var(--paper))',
    'aside nav button.current, .org b':
      'box-shadow:inset 1px 2px 1px #ffffff80,inset -2px -1px 4px var(--af-b)',
    '.metric': 'border-radius:48% 52% 38% 62%',
  },
  flat: {
    '.stats .card:first-child': 'background:var(--accent);color:white',
    '.stats .card:first-child small': 'color:white',
    '.metric, .org b': 'border-radius:0',
    '.trackerHeading, .gate>.card': 'border-block-end:4px solid var(--af-link)',
  },
  flat2: {
    '.trackerHeading, .gate>.card': 'border-inline-start:4px solid var(--af-link)',
    '.metric': 'border-radius:10px',
    '.card h3': 'color:var(--af-link)',
  },
  material: {
    '.metric, .trackerHeading>button': 'border-radius:50%',
    'aside nav .current': 'box-shadow:0 4px 12px #20182d33',
    '.stats .card': 'background:var(--tint)',
    '.trackerHeading, .gate>.card': 'border:1px solid var(--line)',
  },
  minimal: {
    '.trackerHeading, .filters': 'border:0;border-bottom:1px solid var(--line);border-radius:0',
    '.metric': 'background:none;color:var(--muted);width:20px;height:20px',
    '.stats strong': 'font-weight:560;letter-spacing:-1px',
    'aside .org b': 'background:none;color:var(--ink);outline:none',
  },
  swiss: {
    '.trackerHeading, .gate>.card': 'border:0;border-top:5px solid var(--af-link)',
    '.trackerHeading h1':
      'font-size:clamp(24px,3.4cqi,46px);line-height:1.1;letter-spacing:-.05em;font-weight:850',
    '.card h3':
      'text-transform:uppercase;letter-spacing:.035em;border-top:2px solid var(--ink);padding-top:9px',
    '.metric': 'background:none;color:var(--af-link);height:24px;width:24px',
  },
  bento: {
    '.trackerHeading, .gate>.card': 'box-shadow:0 2px 0 var(--line)',
    '.stats .card:nth-child(2)': 'background:color-mix(in srgb,var(--af-b) 14%,var(--paper))',
    '.metric': 'border-radius:10px',
  },
  luxe: {
    '.card h3, .stats strong, .org strong': 'font-family:var(--af-font)',
    '.card h3, .org strong': 'color:var(--af-alt)',
    '.trackerHeading, .gate>.card': 'outline:1px solid var(--af-alt);outline-offset:-6px',
    '.metric': 'background:none;color:var(--af-alt);border:1px solid currentColor;border-radius:50%',
    'aside nav button.current':
      'background:var(--tint);color:var(--af-alt);box-shadow:inset 2px 0 var(--af-alt)',
  },
  brutal: {
    'aside nav button, .card h3, .gate h1': 'text-transform:uppercase;font-weight:800',
    '.metric': 'color:var(--ink);border:2px solid;background:var(--paper)',
    '.org b, .metric': 'border-radius:0',
    '.trackerHeading, .gate>.card, .dataScroll th': 'border-bottom:5px solid var(--ink)',
  },
  neo: {
    '.stats .card:first-child': 'background:color-mix(in srgb,var(--af-b) 32%,var(--paper))',
    '.metric': 'border:2px solid var(--ink);box-shadow:2px 2px var(--ink)',
    'aside nav button.current': 'box-shadow:inset 0 0 0 2px var(--ink),2px 2px var(--ink)',
    '.card h3': 'font-weight:850',
  },
  bauhaus: {
    '.trackerHeading, .gate>.card': 'border-block-start:5px solid #1753a1',
    '.card h3': 'border-inline-start:8px solid #db3830;padding-left:10px',
    '.org b': 'border-radius:50%',
  },
  maximal: {
    '.trackerHeading,.gate>.card': 'border:4px double var(--af-alt)',
    '.metric': 'border:2px dashed var(--af-alt);outline:1px solid var(--af-link);outline-offset:2px',
    '.card h3': 'font-style:italic;color:var(--af-alt)',
  },
  pop: {
    '.card h3': 'text-transform:uppercase;font-style:italic;font-weight:850',
    '.metric': 'border:2px solid var(--ink);border-radius:50% 50% 50% 0',
    '.stats strong': 'font-weight:880;font-style:italic',
  },
  memphis: {
    '.metric': 'border:2px dotted currentColor',
    '.trackerHeading h1': 'letter-spacing:-.03em;font-weight:780',
    '.card h3':
      'color:var(--af-link);text-decoration:underline wavy var(--af-b);text-underline-offset:5px',
  },
  riso: {
    '.card h3, .stats strong': 'font-family:var(--af-body);color:var(--af-link);font-weight:800',
    '.metric': 'border:1px solid var(--af-link);box-shadow:2px 2px var(--af-b)',
  },
  y2k: {
    '.trackerHeading, .gate>.card':
      'background:linear-gradient(165deg,var(--paper) 18%,var(--tint) 54%,var(--paper) 55%);box-shadow:inset 0 2px 3px #fff7,0 3px 7px #55167526',
    '.trackerHeading h1, .gate h1':
      'color:var(--af-link);font-style:italic;font-weight:850;letter-spacing:-.055em',
    '.metric': 'box-shadow:inset 0 3px 0 #ffffffae,inset 0 -3px 4px #8828be33',
  },
  aero: {
    '.metric':
      'border-radius:50%;box-shadow:inset 0 3px 1px #fff,inset 0 -4px 8px #2b77a33d,0 2px 3px #134b5924',
    '.trackerHeading,.gate>.card':
      'border-bottom:4px solid var(--af-b);background:linear-gradient(170deg,var(--paper),var(--tint))',
  },
  cyber: {
    '.trackerHeading, .gate>.card': 'border-block:2px solid var(--af-alt)',
    '.trackerHeading h1, .card h3, .gate h1':
      'color:var(--af-alt);letter-spacing:.02em;text-transform:uppercase',
    '.metric':
      'background:var(--paper);border:1px solid currentColor;color:var(--af-alt);border-radius:0',
    'aside nav button.current': 'box-shadow:inset 4px 0 var(--af-b)',
  },
  core: {
    '.trackerHeading, .gate>.card': 'border-inline:5px double var(--af-alt)',
    '.card h3': 'font-family:monospace;letter-spacing:.06em;text-transform:uppercase',
    '.metric': 'border-radius:50%;background:transparent;color:var(--af-alt);border:1px dashed',
  },
  wave: {
    '.trackerHeading h1,.gate h1':
      'font-weight:850;letter-spacing:-.025em;font-style:italic;text-transform:uppercase;text-shadow:1px 2px 0 color-mix(in srgb,var(--af-b) 40%,transparent)',
    '.metric': 'border-radius:50%;border:2px solid var(--af-alt)',
    '.card h3': 'color:var(--af-alt)',
  },
  vapor: {
    '.trackerHeading, .gate>.card': 'border-top:6px solid var(--af-b)',
    '.card h3,.stats strong': 'font-style:italic;color:var(--af-link)',
    '.trackerHeading h1': 'letter-spacing:.05em',
  },
  future: {
    '.metric': 'border-radius:50%;outline:1px solid var(--af-alt);outline-offset:2px',
    '.card h3': 'color:var(--af-link);text-transform:uppercase',
    '.trackerHeading, .gate>.card': 'border-block-start:4px solid var(--af-link)',
  },
  pixel: {
    '.trackerHeading, .gate>.card': 'border-style:solid;border-width:3px',
    '.org b, .metric': 'border-radius:0;box-shadow:inset 0 0 0 2px var(--af-alt)',
    'aside nav button.current': 'box-shadow:inset 0 -3px 0 var(--af-b)',
  },
  deco: {
    '.card h3, .trackerHeading h1,.gate h1': 'color:var(--af-alt);letter-spacing:.05em',
    '.metric':
      'border:3px double var(--af-alt);color:var(--af-alt);background:none;transform:rotate(45deg)',
    '.metric svg': 'transform:rotate(-45deg)',
    '.trackerHeading, .gate>.card': 'border-block:4px double var(--af-alt)',
  },
  steam: {
    '.metric': 'box-shadow:0 0 0 2px var(--paper),0 0 0 4px var(--af-alt);border-radius:50%',
    '.trackerHeading,.gate>.card': 'border:3px ridge var(--af-alt)',
    '.card h3': 'font-variant:small-caps;font-size:1.3em',
  },
  scrap: {
    '.trackerHeading, .gate>.card': 'border-style:dashed',
    '.metric': 'border-radius:2px;transform:rotate(-6deg)',
    '.card h3': 'color:var(--af-link);font-style:italic',
  },
  paper: {
    '.metric': 'border-radius:36% 55% 63% 42%',
    '.card h3,.stats strong': 'font-family:var(--af-font);font-weight:530',
    '.trackerHeading,.gate>.card': 'border-bottom:2px solid var(--af-alt)',
  },
  mesh: {
    '.trackerHeading,.gate>.card':
      'background:linear-gradient(115deg,var(--paper) 40%,var(--tint),var(--paper))',
    '.metric': 'border-radius:50%;box-shadow:0 3px 8px color-mix(in srgb,var(--af-b) 40%,transparent)',
    '.stats strong': 'color:var(--af-link)',
  },
  aurora: {
    '.trackerHeading h1,.gate h1': 'letter-spacing:-.03em;font-weight:620',
    '.trackerHeading, .gate>.card': 'border-top:2px solid var(--af-alt)',
    '.metric': 'border-radius:45% 75% 32% 63%;outline:1px solid var(--af-b)',
  },
}
function accents(id) {
  const scope = ':is(.track,.entry)[data-skin="' + id + '"] '
  return Object.entries(components[id] || {})
    .map(
      ([selectors, body]) =>
        selectors
          .split(',')
          .map((s) => scope + s.trim())
          .join(',') +
        '{' +
        body +
        '}',
    )
    .join('')
}

const animations = {
  liquid:
    '[data-skin="liquid"][data-quality="Full"]:not(.still)::before{background-size:160% 160%;animation:afSky 16s ease-in-out infinite alternate} [data-skin="liquid"][data-quality="Full"]:not(.still) .metric {animation:afFloat 6s ease-in-out infinite alternate} ',
}
export function ornaments(selected = Object.keys(components)) {
  const ids = [...new Set(selected)]
  const regular = ids.map((k) => (rules[k] || '') + accents(k)).join('')
  const motion = ids.map((k) => animations[k] || '').join('')
  return (
    '@media screen{' +
    regular +
    (motion ? '@media(prefers-reduced-motion:no-preference){' + motion + '}' : '') +
    '}'
  )
}
