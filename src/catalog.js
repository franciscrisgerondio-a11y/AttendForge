import { byId } from './themes.js'
import { applyPreset } from './theme-engine.js'
import { emptyDesign } from './palette-engine.js'

// Each row pairs an art direction with a workspace, navigation, chart and motion recipe.
const groups = {
  Professional: `Boardroom luxe Executive Side Square Luxury
Audit swiss Classic Top Square Static
Quarterly bento Executive Side Gradient Professional
Branch flat2 Campus Compact Pill Minimal
Operations core Command_center Side Square Professional
Reception soft Kiosk Bottom Rounded Organic
Ledger minimal Classic Compact Striped Static
Summit material Executive Top Rounded Material
Briefing paper Minimal Side Square Minimal
Dispatch flat Mobile_first Bottom Pill Professional`,
  Education: `Classroom flat2 Academy Side Rounded Professional
University swiss Campus Top Square Static
Homeroom soft Academy Compact Pill Organic
Academy paper Classic Side Striped Minimal
Laboratory core Campus Side Gradient Futuristic
Seminar minimal Minimal Top Rounded Static
Playgroup clay Academy Bottom Rounded Playful
Workshop bauhaus Material Compact Square Material
Library riso Classic Top Striped Static
Fieldwork mesh Mobile_first Bottom Pill Organic`,
  Minimal: `Whitespace minimal Minimal Side Square Static
Index swiss Minimal Compact Rounded Minimal
Monograph paper Classic Top Square Static
Outline flat Minimal Bottom Pill Minimal
Baseline flat2 Classic Side Rounded Static
Grid bento Minimal Compact Square Professional
Quietude soft Minimal Side Rounded Static
Journal minimal Academy Top Striped Minimal
Slate swiss Executive Compact Square Static
Pocket flat Mobile_first Bottom Rounded Minimal`,
  'Modern SaaS': `Dashboard bento Command_center Side Gradient Material
Relay material Material Bottom Pill Material
Pipeline flat2 Executive Compact Rounded Professional
Console core Command_center Top Square Futuristic
Stack glass Campus Side Pill Liquid
Portal mesh Academy Compact Gradient Organic
Scale minimal Executive Side Square Static
Beacon flat Campus Bottom Striped Minimal
Launch aurora Material Top Gradient Cinematic
Orbit aero Mobile_first Bottom Rounded Playful`,
  Glass: `Glacier frost Campus Compact Gradient Liquid
Crystal glass Minimal Side Pill Luxury
Refraction liquid Executive Top Rounded Liquid
Opal frost Event Bottom Gradient Cinematic
Prism glass Material Compact Striped Futuristic
Lens liquid Kiosk Bottom Pill Playful
Mist soft Campus Top Rounded Organic
Dewdrop aero Academy Side Gradient Liquid`,
  Dark: `Midnight luxe Classic Compact Square Luxury
Obsidian core Minimal Top Rounded Minimal
Graphite swiss Executive Side Striped Static
Terminal cyber Command_center Compact Square Futuristic
Afterhours wave Event Bottom Pill Retro
Carbon minimal Minimal Compact Square Static
Indigo aurora Campus Side Gradient Cinematic
Eclipse future Kiosk Top Pill Futuristic`,
  Nature: `Evergreen soft Campus Side Rounded Organic
Tidal liquid Mobile_first Bottom Pill Liquid
Meadow paper Academy Side Square Static
Canopy mesh Classic Top Rounded Organic
Dune riso Event Compact Striped Retro
Alpine frost Executive Side Gradient Cinematic
Botanical scrap Campus Compact Square Organic
Lagoon glass Event Bottom Gradient Liquid`,
  Animated: `Solstice aurora Event Side Gradient Cinematic
Momentum neo Material Bottom Striped Energetic
Ripple liquid Minimal Compact Pill Liquid
Firefly mesh Campus Bottom Rounded Playful
Glide aero Executive Top Gradient Organic
Pulse wave Command_center Bottom Pill Energetic
Nebula vapor Event Top Gradient Retro
Breeze frost Academy Side Rounded Organic
Voltage future Material Compact Square Futuristic
Parade memphis Kiosk Side Striped Playful`,
  Futuristic: `Telemetry core Executive Compact Square Futuristic
Hologram liquid Command_center Top Pill Liquid
Circuit cyber Classic Side Striped Futuristic
Station future Command_center Bottom Rounded Professional
Vector neo Kiosk Top Square Energetic
Satellite mesh Executive Side Gradient Cinematic
Quantum glass Command_center Compact Pill Futuristic
Signal wave Mobile_first Bottom Gradient Retro`,
  Editorial: `Masthead paper Executive Top Square Minimal
Gazette swiss Classic Side Striped Static
Folio riso Academy Top Square Retro
Edition minimal Campus Compact Pill Static
Archive scrap Classic Side Rounded Organic
Review deco Executive Compact Gradient Luxury`,
  Events: `Gate neo Event Bottom Square Energetic
Festival pop Event Side Pill Playful
Conference swiss Event Compact Rounded Professional
Stage wave Kiosk Bottom Gradient Cinematic
Exhibition deco Event Top Square Luxury
SummitPass frost Kiosk Side Pill Liquid
Meetup clay Mobile_first Bottom Rounded Playful
Guestbook paper Event Compact Striped Minimal`,
  Sports: `Arena brutal Command_center Top Square Energetic
Sprint neo Mobile_first Bottom Striped Energetic
Club material Campus Compact Rounded Material
Teamwork bento Academy Bottom Pill Professional
Track core Kiosk Compact Gradient Futuristic
Tournament pop Event Top Square Playful`,
  Creative: `Collage scrap Material Top Striped Playful
Arcade pixel Kiosk Side Square Retro
Confetti memphis Event Bottom Rounded Playful
Studio bauhaus Minimal Side Square Material
Poster maximal Event Compact Striped Energetic
Sticker pop Academy Side Pill Playful
Mixtape y2k Mobile_first Bottom Gradient Retro
Press riso Classic Compact Square Static`,
  Accessibility: `Clarity swiss Academy Side Square Static
Daylight minimal Campus Side Rounded Static
Contrast flat Classic Top Striped Static
Focus material Minimal Bottom Pill Static
Reading paper Minimal Top Rounded Static
Reach flat2 Mobile_first Bottom Square Static`,
  Luxury: `Gilded deco Classic Top Square Luxury
Velvet luxe Event Side Gradient Luxury
Atelier steam Executive Side Rounded Retro
Pearl frost Minimal Compact Pill Luxury`,
}
export const catalog = Object.entries(groups).flatMap(([group, text]) =>
  text.split('\n').map((line) => {
    const [name, base, layout, nav, chart, profile] = line.split(' ')
    const t = byId(base)
    return {
      name,
      id: 'af-' + name.toLowerCase(),
      base,
      layout: layout.replace('_', ' '),
      group,
      nav,
      chart,
      profile,
      description: t.description,
      mode: group === 'Dark' ? 'Dark' : group === 'Accessibility' ? 'Light' : t.preferred,
      moving: profile !== 'Static',
      cost: profile === 'Static' ? 'Low' : t.cost,
    }
  }),
)
export function buildLook(p, t) {
  const next = applyPreset(p, t.base)
  const st = next.studio
  const free = (k) => !st.locks.includes(k) && !st.manual.includes(k)
  const settings = { layout: t.layout, nav: t.nav, mode: t.mode, motion: t.moving }
  if (t.group === 'Accessibility')
    Object.assign(settings, {
      font: 'Inter',
      spacing: 'Spacious',
      density: 'Large',
      buttons: 'Solid',
      shadow: 'None',
    })
  if (t.group === 'Editorial') settings.font = 'Fraunces'
  if (t.group === 'Sports') settings.table = 'Striped'
  for (const [key, value] of Object.entries(settings)) if (free(key)) next[key] = value
  if (free('chart')) st.edits.chart = t.chart
  if (t.group === 'Animated' && free('background')) st.edits.background = 'Animated'
  if (t.group === 'Accessibility' && free('scale')) st.edits.scale = 120
  if (free('motion')) st.advanced = { ...(st.advanced || emptyDesign()), preset: t.profile }
  return next
}
