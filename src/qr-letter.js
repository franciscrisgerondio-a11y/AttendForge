export const draftDefault = {
  subject: 'Your attendance QR code — {{Organization}}',
  message:
    'Good morning, {{FirstName}}!\n\nPlease present your personal QR code whenever you attend a session.\n\nThank you!',
}
export const sample = {
  name: 'Sample Member',
  id: 'DEMO',
  g: 'Example group',
  qr: 'AttendForge sample only',
}
export function fields(p, x) {
  return {
    Name: x.name,
    FirstName: x.name.trim().split(/\s+/)[0],
    MemberID: x.id,
    Group: x.g,
    Organization: p.school || p.title,
    TrackerName: p.title,
  }
}
const escape = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export function letter(p, x, draft, qr, preview = false) {
  const tags = fields(p, x)
  const expand = (s) => s.replace(/{{(\w+)}}/g, (all, k) => (Object.hasOwn(tags, k) ? tags[k] : all))
  const subject = expand(draft.subject).replace(/[\x00-\x1f\x7f]/g, ' ')
  const message = expand(draft.message)
  const v = { ...p.appearance?.base?.vars, ...p.mailTheme }
  const color = (key, fallback) =>
    /^#(?:[\da-f]{3}|[\da-f]{6})$|^rgb\([\d, ]+\)$/i.test(v[key]) ? v[key] : fallback
  const ink = color('--ink', '#172335'),
    paper = color('--paper', '#ffffff'),
    accent = color('--af-link', color('--accent', '#186258')),
    alt = color('--af-alt', accent)
  const font = /mono/i.test(p.mailTheme?.font)
    ? 'Courier New,monospace'
    : /georgia|times|^serif|, serif/i.test(p.mailTheme?.font)
      ? 'Georgia,serif'
      : 'Arial,sans-serif'
  const images = {}
  function image(key, data, style, label) {
    if (!/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(data)) return ''
    images[key] = data
    return (
      '<img alt="' +
      label +
      '" src="' +
      (preview ? data : 'cid:' + key + '@attendforge') +
      '" style="display:block;margin:0 auto;max-width:100%;height:auto;' +
      style +
      '">'
    )
  }
  const html =
    '<div style="background:' +
    paper +
    ';color:' +
    ink +
    ';font:16px/1.5 ' +
    font +
    ';overflow-wrap:anywhere;text-align:center;border-top:6px solid ' +
    accent +
    ';border-bottom:3px solid ' +
    alt +
    ';padding:18px 12px;max-width:540px;margin:auto">' +
    image('logo', p.logo, 'max-height:68px;width:auto', 'Organization logo') +
    '<strong style="display:block;margin:8px 0 16px">' +
    escape(tags.Organization) +
    '</strong>' +
    image('banner', p.banner, 'width:100%', '') +
    '<div style="text-align:left;margin:18px 0">' +
    escape(message).replace(/\r?\n/g, '<br>') +
    '</div><div style="margin:auto;padding:14px;max-width:252px;border:1px solid ' +
    accent +
    ';border-radius:12px">' +
    image('code', qr, 'width:214px', 'Personal QR code') +
    '<strong style="display:block;margin-top:10px">' +
    escape(x.name) +
    '</strong>' +
    escape(x.id) +
    ' · ' +
    escape(x.g) +
    '</div><div style="font-size:14px;margin-top:14px">Keep this code private.<br>' +
    escape(p.title) +
    '</div></div>'
  return {
    subject,
    html,
    images,
    text: [
      tags.Organization,
      message,
      x.name,
      x.id,
      x.g,
      'Your personal QR is attached. Keep this code private.',
      p.title,
    ].join('\r\n\r\n'),
  }
}
