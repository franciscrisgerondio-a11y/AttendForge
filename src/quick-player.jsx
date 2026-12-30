import { askUser } from './ask.js'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { QuickApp } from './quick.jsx'
const seed = JSON.parse(document.querySelector('#configuration').textContent)
document.title = seed.options.title
createRoot(document.getElementById('root')).render(<QuickApp seed={seed} />)
if (document.querySelector('link[rel=manifest]') && 'serviceWorker' in navigator)
  navigator.serviceWorker
    .register('./sw.js')
    .catch(
      async () => await askUser.alert('Offline installation failed. Reopen over HTTPS and try again.'),
    )
