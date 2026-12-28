import { eraseOldDeviceData } from './lib/storage'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { pauseOffscreenAnimations } from './lib/perf'
import './styles/index.css'
import { isEtsyHost } from './lib/etsyHost'
import { initialTheme } from './lib/theme'

document.documentElement.dataset.theme = initialTheme()

// After a new version is published, a tab that was already open may ask for page files that
// no longer exist. Reload once to pick up the new version instead of showing a blank page.
window.addEventListener('vite:preloadError', (e) => {
  try {
    const last = Number(sessionStorage.getItem('se:reloaded') || 0)
    if (Date.now() - last > 30000) { sessionStorage.setItem('se:reloaded', String(Date.now())); e.preventDefault(); location.reload() }
  } catch { location.reload() }
})
// A sign-in link (invite, confirmation, password reset) that fell back to the homepage:
// send it to the account page, where it finishes signing in.
if (!isEtsyHost(location.hostname) && location.pathname === '/' && /(^#|&)(access_token|error_description)=/.test(location.hash)) {
  history.replaceState(history.state, '', '/account' + location.hash)
}

pauseOffscreenAnimations()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

eraseOldDeviceData()

