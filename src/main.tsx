import React from 'react'
import { createRoot } from 'react-dom/client'
import { StoreProvider } from './store'
import { ReplyPage } from './views/Reply'
import App from './App'
import MobilePreview from './MobilePreview'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'
import './layout.css'
import './themes.css'
import './studio.css'
import './lists.css'
import './native.css'
import { native } from './native'

const replying=!native && location.pathname==='/rsvp'
const token=replying ? location.hash.slice(1) : ''
// Distinct URL forces a fresh document if a second invitation opens in this tab.
if(replying) history.replaceState(null,'','/rsvp?open')

// Register service worker for PWA install + offline cache
if (!native && !replying && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {replying ? <ReplyPage token={token}/> : window.self===window.top && new URLSearchParams(location.search).get('preview')==='mobile'
      ? <MobilePreview />
      : <StoreProvider>
      <App />
    </StoreProvider>}
  </React.StrictMode>,
)
