import { validAddress } from './recipient.js'
import { letter } from './qr-letter.js'
import { issueCode, renderCode } from './qr-render.js'
import jsQR from 'jsqr'

function base64(text) {
  const bytes = new TextEncoder().encode(text)
  let out = ''
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(out)
}
function header(text) {
  // Keep each encoded word below the RFC 2047 limit without splitting a code point.
  return text
    .match(/[\s\S]{1,10}/gu)
    .map((chunk) => '=?UTF-8?B?' + base64(chunk) + '?=')
    .join('\r\n ')
}
const fold = (s) => s.match(/.{1,76}/g).join('\r\n')
export function encodeMail(to, { subject, text, html, images }) {
  if (!validAddress(to) || !images.code?.startsWith('data:image/png;base64,') || !subject.trim())
    throw Error('Check the recipient, QR and subject.')
  const lines = ['To: ' + to, 'Subject: ' + header(subject), 'MIME-Version: 1.0']
  const multi = (type, key) =>
    lines.push('Content-Type: multipart/' + type + '; boundary="' + key + '"', '', '--' + key)
  multi('mixed', 'af_mixed')
  multi('alternative', 'af_alt')
  const body = (subtype, value) =>
    lines.push(
      'Content-Type: text/' + subtype + '; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      fold(base64(value)),
    )
  body('plain', text)
  lines.push('--af_alt')
  multi('related', 'af_related')
  body('html', html)
  function image(key, attachment) {
    const [meta, data] = images[key].split(',')
    lines.push(
      'Content-Type: ' + meta.slice(5, -7),
      'Content-Transfer-Encoding: base64',
      ...(attachment
        ? ['Content-Disposition: attachment; filename="AttendForge-QR.png"']
        : ['Content-Disposition: inline', 'Content-ID: <' + key + '@attendforge>']),
      '',
      fold(data),
    )
  }
  for (const key of Object.keys(images)) {
    lines.push('--af_related')
    image(key, false)
  }
  lines.push('--af_related--', '--af_alt--', '--af_mixed')
  image('code', true)
  lines.push('--af_mixed--', '')
  return base64(lines.join('\r\n')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export async function decoded(data) {
  const img = new Image()
  img.src = data
  await img.decode()
  const canvas = document.createElement('canvas')
  const size = (canvas.width = canvas.height = img.naturalWidth)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const pixels = ctx.getImageData(0, 0, size, size).data
  canvas.width = canvas.height = 1
  return jsQR(pixels, size, size, { inversionAttempts: 'dontInvert' })?.data
}
export async function prepareMail(p, x, draft) {
  if (!x.qr || !validAddress(x.contactEmail)) throw Error('Missing QR or invalid address.')
  let png = await issueCode(x.qr, p.card, 640, p.logo).catch(() => null)
  if (!png || (await decoded(png)) !== x.qr) {
    png = renderCode(x.qr, null, 640)
    if ((await decoded(png)) !== x.qr) throw Error('Unable to verify QR. No message sent.')
  }
  return encodeMail(x.contactEmail, letter(p, x, draft, png))
}
export async function gmail(token, raw) {
  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(45000),
      redirect: 'error',
    })
    if (res.ok && (await res.json()).id) return { status: 'Sent' }
    if ([401, 403, 429].includes(res.status))
      return {
        status: 'Failed',
        stop: true,
        reason:
          res.status === 401
            ? 'Google authorization expired. Reconnect to retry.'
            : 'Gmail permission or sending limit reached. Check access or retry later.',
      }
    if ([400, 404, 413, 422].includes(res.status))
      return {
        status: 'Failed',
        reason: 'Gmail rejected the message. Check the address and message size.',
      }
  } catch {}
  return {
    status: 'Uncertain',
    stop: true,
    reason: 'Delivery unconfirmed. Check Gmail Sent before taking further action.',
  }
}
