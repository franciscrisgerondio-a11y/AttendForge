export function mailbox(value) {
  const [user, domain] = String(value || '')
    .trim()
    .toLowerCase()
    .split('@')
  if (domain === 'gmail.com' || domain === 'googlemail.com')
    return user.split('+')[0].replaceAll('.', '') + '@gmail.com'
  return String(value || '')
    .trim()
    .toLowerCase()
}
export function validAddress(value) {
  return (
    typeof value === 'string' &&
    value.length <= 254 &&
    !/\s|\.\./.test(value) &&
    !value.startsWith('.') &&
    !value.includes('.@') &&
    /^[a-z0-9_+.%'-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(
      value,
    )
  )
}
export function classify(rows, now = Date.now()) {
  const counts = new Map()
  for (const { contactEmail: e } of rows)
    if (e) counts.set(mailbox(e), (counts.get(mailbox(e)) || 0) + 1)
  return rows.map((x) => ({
    ...x,
    reason: !x.active
      ? 'Archived'
      : !x.qr
        ? 'No QR'
        : x.expires > 0 && x.expires <= now
          ? 'Expired'
          : !x.contactEmail
            ? 'Missing'
            : !validAddress(x.contactEmail)
              ? 'Invalid'
              : counts.get(mailbox(x.contactEmail)) > 1
                ? 'Shared'
                : 'Ready',
  }))
}
