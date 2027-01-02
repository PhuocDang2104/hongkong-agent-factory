import { guidePreview, hostedTour } from '../deployment'

// First visits to Factory on desktop Chrome start with the Mirror guide. It is shown until the
// person skips it or starts a session, and never where the extension cannot be installed.
const key = 'atoms.mirror.setup'
const previewKey = 'atoms.local.quickstart'

export function rememberGuide(next:'agents'|'pa') {
  if (guidePreview) try { localStorage.setItem(previewKey,next) } catch { /* Optional preference. */ }
}

export function previewEntry() {
  try {
    const next = localStorage.getItem(previewKey)
    if (next === 'agents') return '/?view=agents&mode=2d'
    if (next === 'pa') return '/?view=pa'
  } catch { /* A private window can run the example without storage. */ }
  return '/?view=welcome'
}

export function desktopChrome(agent = navigator.userAgent) {
  return /Chrome\/\d/.test(agent) && !/Edg|OPR|Android|Mobile|coc_coc|SamsungBrowser/i.test(agent)
}
export function mirrorWelcome() {
  try { return desktopChrome() && localStorage.getItem(key) === null }
  catch { return false }
}
// Sign-in and the landing buttons share this, so staying signed in does not skip the guide.
export function factoryEntry() {
  if (guidePreview) return previewEntry()
  if (hostedTour) return '/?view=agents&intro=1'
  return mirrorWelcome() ? '/?view=mirror-setup&welcome=1' : '/?view=agents&intro=1'
}
export function finishWelcome() {
  try { localStorage.setItem(key, 'done') } catch { /* The guide can also be skipped next time. */ }
}
