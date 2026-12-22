// Only include the selected styles' custom rules in a generated tracker.
const rules = {
  swiss:
    '[data-skin="swiss"] h1{text-transform:uppercase} [data-skin="swiss"] .trackerHeading {border-inline:0;border-top:5px solid var(--af-link)} [data-skin="swiss"] h1{font-size:clamp(26px,4vw,50px);letter-spacing:-.05em} ',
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
const animations = {
  liquid:
    '[data-skin="liquid"][data-quality="Full"]:not(.still)::before{background-size:160% 160%;animation:afSky 16s ease-in-out infinite alternate} [data-skin="liquid"][data-quality="Full"]:not(.still) .metric {animation:afFloat 6s ease-in-out infinite alternate} ',
}
export function ornaments(selected = Object.keys(rules)) {
  const ids = [...new Set(selected)]
  const regular = ids.map((k) => rules[k] || '').join('')
  const motion = ids.map((k) => animations[k] || '').join('')
  return (
    '@media screen{' +
    regular +
    (motion ? '@media(prefers-reduced-motion:no-preference){' + motion + '}' : '') +
    '}'
  )
}
