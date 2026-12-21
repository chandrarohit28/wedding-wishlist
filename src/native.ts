import type { AppData, CategoryId } from './types'

type Launch = { glass?:boolean; view: string; category?: CategoryId; demo: boolean; data?: AppData; online: boolean }

declare global {
  interface Window {
    wishlistLaunch?: Launch
    ReactNativeWebView?: { postMessage: (json: string) => void }
  }
}

export const native = typeof window !== 'undefined' ? window.wishlistLaunch : undefined
if (native) document.documentElement.classList.add('native')

export function sendNative(message: object) {
  if (native) window.ReactNativeWebView?.postMessage(JSON.stringify(message))
}

export function reloadPlanner() {
  if (native) sendNative({ type: 'restart', demo: false })
  else location.reload()
}
