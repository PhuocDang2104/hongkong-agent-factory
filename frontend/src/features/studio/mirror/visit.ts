// First visits to Factory on desktop Chrome start with the Mirror guide. It is shown until the
// person skips it or starts a session, and never where the extension cannot be installed.
const key = 'atoms.mirror.setup'

export function desktopChrome(agent = navigator.userAgent) {
  return /Chrome\/\d/.test(agent) && !/Edg|OPR|Android|Mobile|coc_coc|SamsungBrowser/i.test(agent)
}
export function mirrorWelcome() {
  try { return desktopChrome() && localStorage.getItem(key) === null }
  catch { return false }
}
// Sign-in and the landing buttons share this, so staying signed in does not skip the guide.
export function factoryEntry(vi: boolean) {
  return (mirrorWelcome() ? '/?view=mirror-setup&welcome=1' : '/?view=agents&intro=1') + (vi ? '&lang=vi' : '')
}
export function finishWelcome() {
  try { localStorage.setItem(key, 'done') } catch { /* The guide can also be skipped next time. */ }
}
