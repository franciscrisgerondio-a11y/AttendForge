// A top-layer dialog can appear over an existing editor or a scanner modal.
function ask(type, text) {
  return new Promise((resolve) => {
    const focus = document.activeElement
    const root =
      focus?.closest('.track,.entry,.afSpace,.quickHome,.editor11,.hubOffline') ||
      document.querySelector('.hubBar') ||
      document.querySelector('.track:not(.demo),.entry') ||
      document.body
    const style = getComputedStyle(root)
    const box = document.createElement('dialog')
    box.className = 'afAsk'
    box.style.setProperty('--tone', style.getPropertyValue('--accent').trim() || '#2357ca')
    box.classList.toggle('night', root.classList.contains('Dark') || root.dataset.tone === 'Dark')
    const add = (tag, label) => {
      const el = document.createElement(tag)
      el.textContent = label
      box.append(el)
      return el
    }
    const title =
      type === 'prompt'
        ? 'Secure entry'
        : type === 'alert'
          ? 'AttendForge'
          : /^Finalize/.test(text)
            ? 'Finalize session?'
            : 'Please confirm'
    box.setAttribute('aria-label', title)
    add('h2', title)
    const msg = add('p', text)
    msg.id = 'ask-' + crypto.randomUUID()
    box.setAttribute('aria-describedby', msg.id)
    const input = type === 'prompt' ? add('input', '') : null
    if (input) {
      input.type = 'password'
      input.autocomplete = 'off'
      input.setAttribute('aria-label', text)
    }
    const actions = add('div', '')
    const button = (label, ok) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      actions.append(b)
      b.onclick = () => box.close(ok ? 'yes' : 'no')
      return b
    }
    const cancel = type !== 'alert' && button('Cancel', false)
    const yes = button(
      type === 'alert'
        ? 'Got it'
        : type === 'prompt'
          ? 'Continue'
          : /^Finalize/.test(text)
            ? 'Finalize session'
            : 'Confirm',
      true,
    )
    if (input)
      input.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          yes.click()
        }
      }
    box.onclose = () => {
      const ok = box.returnValue === 'yes'
      box.remove()
      if (focus?.isConnected) focus.focus({ preventScroll: true })
      resolve(input ? (ok ? input.value : null) : ok)
    }
    document.body.append(box)
    box.showModal()
    ;(input || cancel || yes).focus()
  })
}
export const askUser = {
  confirm: (t) => ask('confirm', t),
  alert: (t) => ask('alert', t),
  prompt: (t) => ask('prompt', t),
}
