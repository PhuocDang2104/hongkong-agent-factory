import type { MouseEvent } from 'react'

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
    tab.location.replace(url)
    return true
  } catch {
    tab?.close()
    return false
  }
}
