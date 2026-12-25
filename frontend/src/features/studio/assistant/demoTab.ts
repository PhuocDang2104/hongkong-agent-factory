import type { MouseEvent } from 'react'

const demoTab = 'atoms-pip-demo'

export function plainClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export function openDemoTab(url: string) {
  let tab: Window | null = null
  try {
    // window.open with noopener also returns null on success. Detach before navigating instead.
    tab = window.open('about:blank', '_blank')
    if (!tab || tab.closed) return false
    tab.opener = null
    tab.name = demoTab
    tab.location.replace(url)
    return true
  } catch {
    tab?.close()
    return false
  }
}

export function backFromDemo(event: MouseEvent<HTMLAnchorElement>) {
  if (window.name !== demoTab || !plainClick(event)) return
  // Keep the ordinary Assistant link if the browser refuses to close the tab.
  window.close()
  if (window.closed) event.preventDefault()
}
